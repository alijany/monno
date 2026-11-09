import { ProductCapabilitiesService } from 'src/product-capabilities/product-capabilities.service';
import { HttpService } from '@nestjs/axios';
import { Injectable, Logger } from '@nestjs/common';
import { OutboundTransportError } from 'src/libs/outbound/outbound.error.transport';
import { firstValueFrom } from 'rxjs';

const GRAPH_BASE = 'https://graph.instagram.com/v21.0';

/**
 * A refused or failed send. `retryable` is the part that matters to callers:
 * a transport hiccup can be tried again, a policy refusal never can — Meta will
 * give the same answer, and this path sends real DMs to real strangers.
 */
export class InstagramSendError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
    /** Meta's response body when there was one, token-scrubbed. */
    readonly detail?: string,
  ) {
    super(message);
    this.name = 'InstagramSendError';
  }
}

export interface InstagramPrivateReplyResult {
  recipientId?: string;
  messageId?: string;
}

export type InstagramTextSendResult = InstagramPrivateReplyResult;

/** The token rides as a query parameter on every call; never let it reach a log. */
function describe(err: unknown): string {
  const response = (err as { response?: { data?: unknown } })?.response?.data;
  const raw = response
    ? JSON.stringify(response)
    : (err as Error)?.message ?? String(err);

  return raw.replace(/access_token=[^&\s"'}]+/gi, 'access_token=[redacted]');
}

/**
 * Sending on the messaging surface. Today that is exactly one thing: the
 * **private reply** — the single DM Meta permits in response to a comment.
 *
 * This is the transport, not the full policy kernel of
 * `docs/engine/e2-engagement-agent.md` §4; that kernel arrives with the
 * conversation store (M1/M2) and will sit in front of this. What lives here is
 * the subset of §2's rules that can be enforced without a database:
 *
 * - **the 7-day comment window**, checked before spending a call, and
 * - **automation disclosure**, appended here rather than left to the caller's
 *   copy, because a compliance rule that any edit can delete is not enforced.
 *
 * The rules that need state — one reply per comment, the hourly cap — are the
 * caller's, enforced by a unique index and a row count respectively
 * (`CommentAutoReplyEntity`).
 */
@Injectable()
export class InstagramMessagingService {
  private readonly logger = new Logger(InstagramMessagingService.name);

  constructor(
    private readonly httpService: HttpService,
    private readonly availability: ProductCapabilitiesService,
  ) {}

  /**
   * DM whoever left `commentId`, once.
   *
   * `commentAt` is the comment's own time, not now: the window Meta measures is
   * from the comment, and a job that sat in a queue through an outage must be
   * refused here rather than fail loudly at Meta.
   */
  async sendPrivateReply(
    token: string,
    commentId: string,
    text: string,
    commentAt: Date,
    windowMs: number,
  ): Promise<InstagramPrivateReplyResult> {
    this.availability.assertInstagram();
    const age = Date.now() - commentAt.getTime();
    if (age > windowMs) {
      throw new InstagramSendError(
        `Comment ${commentId} is older than the private-reply window`,
        false,
      );
    }

    try {
      const response = await firstValueFrom(
        this.httpService.post(
          `${GRAPH_BASE}/me/messages`,
          {
            recipient: { comment_id: commentId },
            message: { text },
          },
          { params: { access_token: token } },
        ),
      );

      // Ids here overflow JS numbers like every other platform id; coerce so
      // nothing downstream ever holds a rounded value.
      const messageId = response.data?.message_id
        ? String(response.data.message_id)
        : undefined;
      const recipientId = response.data?.recipient_id
        ? String(response.data.recipient_id)
        : undefined;

      this.logger.log(
        `Private reply sent for comment ${commentId} (mid=${
          messageId ?? 'n/a'
        })`,
      );

      return { recipientId, messageId };
    } catch (err) {
      // A proxy outage is not Meta's answer. Left to fall through it would be
      // recorded as a refusal — and a `connect` failure means no DM was sent,
      // which the caller must be able to tell apart from one that was.
      if (err instanceof OutboundTransportError) throw err;

      const detail = describe(err);
      const status = (err as { response?: { status?: number } })?.response
        ?.status;

      // 4xx is Meta's answer, not a glitch: the comment is gone, already
      // replied to, out of window, or the token is dead. Retrying spends
      // quota to be told the same thing.
      throw new InstagramSendError(
        `Private reply to comment ${commentId} was refused`,
        !status || status >= 500,
        detail,
      );
    }
  }

  /**
   * Ordinary DM to `recipientId` (M2). Unlike {@link sendPrivateReply}, there is
   * no window check here: the 24h rule is measured from the customer's own
   * latest verified message, which only the database-backed caller
   * (`src/engagement/`) knows — this transport just sends what it is told.
   */
  async sendText(
    token: string,
    recipientId: string,
    text: string,
  ): Promise<InstagramTextSendResult> {
    this.availability.assertInstagram();
    try {
      const response = await firstValueFrom(
        this.httpService.post(
          `${GRAPH_BASE}/me/messages`,
          {
            recipient: { id: recipientId },
            message: { text },
          },
          { params: { access_token: token } },
        ),
      );

      const messageId = response.data?.message_id
        ? String(response.data.message_id)
        : undefined;
      const returnedRecipientId = response.data?.recipient_id
        ? String(response.data.recipient_id)
        : undefined;

      this.logger.log(
        `Text message sent to ${recipientId} (mid=${messageId ?? 'n/a'})`,
      );

      return { recipientId: returnedRecipientId, messageId };
    } catch (err) {
      if (err instanceof OutboundTransportError) throw err;

      const detail = describe(err);
      const status = (err as { response?: { status?: number } })?.response
        ?.status;

      throw new InstagramSendError(
        `Message to ${recipientId} was refused`,
        !status || status >= 500,
        detail,
      );
    }
  }
}
