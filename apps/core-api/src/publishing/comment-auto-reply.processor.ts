import { CreateRequestContext, MikroORM } from '@mikro-orm/core';
import { Process, Processor } from '@nestjs/bull';
import { Logger } from '@nestjs/common';
import { Job } from 'bull';
import { AgencyStatus } from 'src/agency/agency.constants';
import { InstagramAccountService } from 'src/instagram/instagram.account.service';
import {
  InstagramAccountStatus,
  InstagramCommentEvent,
} from 'src/instagram/instagram.constants';
import {
  InstagramMessagingService,
  InstagramSendError,
} from 'src/instagram/instagram.messaging.service';
import { OutboundTransportError } from 'src/libs/outbound/outbound.error.transport';
import { CommentAutoReplyService } from './comment-auto-reply.service';
import {
  COMMENT_REPLY_QUEUE,
  PRIVATE_REPLY_WINDOW_MS,
} from './publishing.constants';

/**
 * One comment, one decision: does it match its post's keyword, and if so, DM
 * the person who left it — exactly once, ever.
 *
 * This is the only place in E2 that sends without a human approving first, and
 * it is deliberately the narrowest possible version of that: the recipient
 * started the conversation by commenting, the agency wrote the words, nothing
 * is generated, and the reply happens once. Everything the answer engine sends
 * (M2/M3) still goes through the operator console — this path is not a
 * precedent for that, and the reason it is safe is that it makes no claims of
 * its own (`docs/engine/e2-engagement-agent.md` §3, invariant 1).
 *
 * Jobs run with `attempts: 1`. A DM cannot be unsent, so an attempt whose
 * outcome we could not read is left alone rather than repeated — the same rule
 * the publish path follows, for the same reason.
 */
@Processor(COMMENT_REPLY_QUEUE)
export class CommentAutoReplyProcessor {
  private readonly logger = new Logger(CommentAutoReplyProcessor.name);

  constructor(
    // Required by @CreateRequestContext: Bull runs outside the HTTP lifecycle.
    private readonly orm: MikroORM,
    private readonly autoReplies: CommentAutoReplyService,
    private readonly accounts: InstagramAccountService,
    private readonly messaging: InstagramMessagingService,
  ) {}

  @Process()
  @CreateRequestContext()
  async handle(job: Job<InstagramCommentEvent>): Promise<void> {
    const event = job.data;

    const post = await this.autoReplies.findArmedPost(event.igMediaId);
    if (!post) return;

    // The agency answering their own post must not DM the agency.
    if (
      event.commenterId &&
      (event.commenterId === post.account.igUserId ||
        event.commenterId === post.account.appScopedId)
    ) {
      return;
    }

    // A suspended agency sends nothing on its own behalf (§2.10). Refused
    // before the keyword is even matched and without a claim row, so nothing
    // records an answer that was never sent — and a comment left during a
    // suspension can still be answered by hand afterwards.
    if (post.agency.status === AgencyStatus.SUSPENDED) {
      this.logger.warn(
        `Post ${post.id}: agency ${post.agency.id} is suspended; not replying.`,
      );
      return;
    }

    if (!this.autoReplies.matches(post.autoReplyKeyword, event.text)) return;

    const body = post.autoReplyMessage?.trim();
    if (!body) {
      // Armed with no message: nothing to send, and inventing one is exactly
      // what this path may never do.
      this.logger.warn(
        `Post ${post.id} is armed but has no auto-reply message; skipping.`,
      );
      return;
    }

    if (post.account.status !== InstagramAccountStatus.CONNECTED) {
      this.logger.warn(
        `Post ${post.id}: account @${post.account.username} is ${post.account.status}; not replying.`,
      );
      return;
    }

    // Checked before claiming, so a comment refused for capacity leaves no row
    // and can be answered by a later delivery if there is room then.
    if (!(await this.autoReplies.hasHourlyCapacity(post.account.id))) {
      this.logger.warn(
        `Account ${post.account.id} is at the hourly private-reply cap; not replying to ${event.igCommentId}.`,
      );
      return;
    }

    const claim = await this.autoReplies.claim(post, event);
    if (!claim) return;

    let token: string;
    try {
      token = this.accounts.getAccessToken(post.account);
    } catch (err) {
      await this.autoReplies.markFailed(claim, (err as Error).message);
      return;
    }

    try {
      await this.messaging.sendPrivateReply(
        token,
        event.igCommentId,
        this.autoReplies.composeMessage(body),
        new Date(event.commentAtMs),
        PRIVATE_REPLY_WINDOW_MS,
      );

      await this.autoReplies.markSent(claim);

      this.logger.log(
        `Auto-replied to @${event.commenterUsername ?? 'unknown'} on post ${
          post.id
        }`,
      );
    } catch (err) {
      // A transport failure is not Meta's answer, and the phase decides what we
      // are allowed to say happened. `connect` means the request never left the
      // proxy, so no DM exists — recorded exactly like a retryable refusal, and
      // a later comment on the same post can still be answered. `inflight` is
      // unknowable and, because a DM cannot be unsent, is never retried: the
      // claim row stays as the record that this comment has had its one reply
      // attempt (`attempts: 1` on the queue does the rest).
      if (err instanceof OutboundTransportError) {
        await this.autoReplies.markFailed(
          claim,
          err.phase === 'connect'
            ? `Could not reach Instagram; no message was sent. ${err.message}`
            : `The connection dropped after the message was sent; the outcome is unknown. ${err.message}`,
        );
        return;
      }

      const detail =
        err instanceof InstagramSendError
          ? err.detail ?? err.message
          : (err as Error).message;

      await this.autoReplies.markFailed(claim, detail);
    }
  }
}
