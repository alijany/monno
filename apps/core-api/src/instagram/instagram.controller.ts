import { ProductCapabilitiesService } from 'src/product-capabilities/product-capabilities.service';
import { InjectQueue } from '@nestjs/bull';
import {
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Logger,
  Post,
  Query,
  Req,
  RawBodyRequest,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bull';
import crypto from 'crypto';
import { Request } from 'express';
import { INSTAGRAM_MESSAGE_QUEUE } from 'src/engagement/engagement.constants';
import { COMMENT_REPLY_QUEUE } from 'src/publishing/publishing.constants';
import {
  InstagramCommentEvent,
  InstagramMessageEvent,
} from './instagram.constants';

/** Shape of the batches Meta posts. Only the parts we read are described. */
interface WebhookBody {
  object?: string;
  entry?: {
    id?: string;
    /** Seconds, not ms — and the only timestamp a comment change carries. */
    time?: number;
    changes?: {
      field?: string;
      value?: {
        id?: string;
        text?: string;
        from?: { id?: string; username?: string };
        media?: { id?: string };
      };
    }[];
    messaging?: {
      sender?: { id?: string };
      recipient?: { id?: string };
      /** Milliseconds — the message's own send time, not `entry.time`. */
      timestamp?: number;
      message?: {
        mid?: string;
        text?: string;
        is_echo?: boolean;
      };
    }[];
  }[];
}

@Controller('instagram/webhook')
export class InstagramWebhookController {
  private readonly logger = new Logger(InstagramWebhookController.name);

  constructor(
    private readonly configService: ConfigService,
    @InjectQueue(COMMENT_REPLY_QUEUE)
    private readonly commentQueue: Queue<InstagramCommentEvent>,
    @InjectQueue(INSTAGRAM_MESSAGE_QUEUE)
    private readonly messageQueue: Queue<InstagramMessageEvent>,
    private readonly availability: ProductCapabilitiesService,
  ) {}

  @Get()
  verify(
    @Query('hub.mode') mode: string,
    @Query('hub.challenge') challenge: string,
    @Query('hub.verify_token') verifyToken: string,
  ): string {
    const expected = this.configService.get<string>(
      'INSTAGRAM_WEBHOOK_VERIFY_TOKEN',
    );

    if (expected && mode === 'subscribe' && verifyToken === expected) {
      return challenge;
    }

    throw new ForbiddenException('Webhook verification failed');
  }

  /**
   * Ack fast, work later (engine doc §5). Meta retries anything it does not get
   * a prompt 200 for, for 36 hours — so the handler's job is to authenticate the
   * batch, put what it recognises on a queue, and return.
   */
  @Post()
  @HttpCode(200)
  async receive(@Req() request: RawBodyRequest<Request>) {
    this.assertSignature(request);
    if (!this.availability.instagram) return { received: true };

    const body = request.body as WebhookBody;
    const events = this.extractComments(body);
    const messageEvents = this.extractMessages(body);

    for (const event of events) {
      // One job per comment, keyed by the comment id: Bull will not hold two
      // jobs for the same comment, which takes the common duplicate off the
      // table before the database claim has to.
      await this.commentQueue.add(event, {
        jobId: `comment:${event.igCommentId}`,
        attempts: 1,
        removeOnComplete: true,
      });
    }

    for (const event of messageEvents) {
      // Keyed by account + mid: an inbound message, its outgoing echo and a
      // retried delivery of either all collapse onto one job.
      await this.messageQueue.add(event, {
        jobId: `message:${event.igUserId}:${event.platformMessageId}`,
        attempts: 1,
        removeOnComplete: true,
      });
    }

    if (!events.length && !messageEvents.length) {
      // Still the M0 surface for everything else — mentions, story replies.
      this.logger.log('Unsupported Instagram webhook delivery.');
    }

    return { received: true };
  }

  /**
   * Reject anything not signed by our app secret.
   *
   * This endpoint stopped being a log tap the moment a payload could make us DM
   * a stranger: without this check, our public URL is an open "send a message
   * from any connected agency's account" API. Fails **closed** — a missing
   * signature, a missing secret or a body we could not capture raw are all
   * refusals, because the alternative is an unauthenticated send path.
   */
  private assertSignature(request: RawBodyRequest<Request>): void {
    const secret = this.configService.get<string>('INSTAGRAM_APP_SECRET');
    if (!secret) {
      this.logger.error(
        'INSTAGRAM_APP_SECRET is not set; refusing every webhook delivery.',
      );
      throw new ForbiddenException('Webhook signature verification failed');
    }

    const header = request.headers['x-hub-signature-256'];
    const raw = request.rawBody;

    if (typeof header !== 'string' || !raw) {
      throw new ForbiddenException('Webhook signature verification failed');
    }

    const expected = `sha256=${crypto
      .createHmac('sha256', secret)
      .update(raw)
      .digest('hex')}`;

    // Constant-time, and length-guarded because timingSafeEqual throws rather
    // than returning false when the buffers differ in size.
    const received = Buffer.from(header);
    const computed = Buffer.from(expected);

    if (
      received.length !== computed.length ||
      !crypto.timingSafeEqual(received, computed)
    ) {
      this.logger.warn('Rejected a webhook delivery with a bad signature.');
      throw new ForbiddenException('Webhook signature verification failed');
    }
  }

  /**
   * Pull the comment changes out of a batch (up to 1000 updates per POST).
   *
   * Anything missing an id, a media id or a text is dropped rather than
   * guessed at: those three are what the auto-reply decision is made of, and a
   * half-read payload is not something to send a DM on.
   */
  private extractComments(body: WebhookBody): InstagramCommentEvent[] {
    if (body?.object !== 'instagram') return [];

    const events: InstagramCommentEvent[] = [];

    for (const entry of body.entry ?? []) {
      const igUserId = entry.id;
      for (const change of entry.changes ?? []) {
        if (change.field !== 'comments') continue;

        const value = change.value ?? {};
        const igCommentId = value.id;
        const igMediaId = value.media?.id;

        if (!igUserId || !igCommentId || !igMediaId || !value.text) continue;

        events.push({
          igUserId: String(igUserId),
          igCommentId: String(igCommentId),
          igMediaId: String(igMediaId),
          text: value.text,
          commenterId: value.from?.id ? String(value.from.id) : undefined,
          commenterUsername: value.from?.username,
        });
      }
    }

    return events;
  }

  /**
   * Pull `messaging[]` entries out of a batch: ordinary inbound text, an
   * outgoing-echo of our own send, or a self-test/malformed event.
   *
   * Dropped rather than guessed at: a sender, recipient and message id are the
   * minimum a conversation can be keyed on, and `sender === recipient` is never
   * a real customer (a self-test artifact, per the engine doc's webhook
   * findings) so it is dropped here rather than left for the service to
   * misclassify.
   */
  private extractMessages(body: WebhookBody): InstagramMessageEvent[] {
    if (body?.object !== 'instagram') return [];

    const events: InstagramMessageEvent[] = [];

    for (const entry of body.entry ?? []) {
      const igUserId = entry.id;
      for (const item of entry.messaging ?? []) {
        const senderId = item.sender?.id;
        const recipientId = item.recipient?.id;
        const platformMessageId = item.message?.mid;

        if (
          !igUserId ||
          !senderId ||
          !recipientId ||
          !platformMessageId ||
          senderId === recipientId
        )
          continue;

        events.push({
          igUserId: String(igUserId),
          senderId: String(senderId),
          recipientId: String(recipientId),
          platformMessageId: String(platformMessageId),
          timestamp: item.timestamp,
          text: item.message?.text,
          isEcho: !!item.message?.is_echo,
        });
      }
    }

    return events;
  }
}
