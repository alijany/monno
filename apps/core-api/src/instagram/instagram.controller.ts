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
import { COMMENT_REPLY_QUEUE } from 'src/publishing/publishing.constants';
import { InstagramCommentEvent } from './instagram.constants';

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
  }[];
}

@Controller('instagram/webhook')
export class InstagramWebhookController {
  private readonly logger = new Logger(InstagramWebhookController.name);

  constructor(
    private readonly configService: ConfigService,
    @InjectQueue(COMMENT_REPLY_QUEUE)
    private readonly commentQueue: Queue<InstagramCommentEvent>,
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

    if (mode === 'subscribe' && verifyToken === expected) {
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

    const body = request.body as WebhookBody;
    const events = this.extractComments(body);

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

    if (!events.length) {
      // Still the M0 surface for everything else — messages, mentions, echoes.
      // Ingestion of those into Conversation/Message is M1 (docs/e2-state.md).
      this.logger.log(`Instagram webhook event: ${JSON.stringify(body)}`);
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
      // Meta reports seconds; every Date in this codebase is ms.
      const commentAtMs = entry.time ? entry.time * 1000 : Date.now();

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
          commentAtMs,
        });
      }
    }

    return events;
  }
}
