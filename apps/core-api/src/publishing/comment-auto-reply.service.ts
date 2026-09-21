import { raw, UniqueConstraintViolationException } from '@mikro-orm/core';
import { InjectRepository } from '@mikro-orm/nestjs/mikro-orm.common';
// The Postgres repository, for `createQueryBuilder` — same import three other
// services in this repo already use for the same reason.
import { EntityRepository } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { InstagramCommentEvent } from 'src/instagram/instagram.constants';
import { BaseRepositoryService } from 'src/libs/orm/orm.repository.service.base';
import { CommentAutoReplyEntity } from './comment-auto-reply.entity';
import {
  AUTO_REPLY_DISCLOSURE,
  AUTO_REPLY_HOURLY_CAP,
  CommentReplyStatus,
  ScheduledPostStatus,
} from './publishing.constants';
import { ScheduledPostEntity } from './scheduled-post.entity';
import { InstagramPrivateReplyResult } from 'src/instagram/instagram.messaging.service';

/**
 * Fold away everything two people typing "the same word" can differ by.
 *
 * Persian makes this more than a `toLowerCase()`: the Arabic ي/ك and the Persian
 * ی/ک are different codepoints that render nearly identically and are produced
 * by different keyboards, a zero-width non-joiner is invisible, and the same
 * digit exists in three scripts. An agency that types `اطلاعات` and a commenter
 * whose keyboard emits `اطلاعـات` mean the same thing, and a trigger that
 * disagrees looks simply broken.
 */
export function normalizeForMatch(value: string): string {
  return value
    .replace(/[\u064A\u0649]/g, '\u06CC') // Arabic ya / alef maksura -> Persian ye
    .replace(/\u0643/g, '\u06A9') // Arabic kaf -> Persian ke
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\u064B-\u0652\u0670\u0640\u200B-\u200D\uFEFF]/g, '') // marks, kashida, ZWNJ, BOM
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Owns the keyword → DM rule: which post a comment belongs to, whether it
 * matched, and the once-only record of every reply sent.
 *
 * The send itself is not here — that is `InstagramMessagingService`, because
 * `src/instagram/` stays the only code that talks to Meta (engine doc §4).
 */
@Injectable()
export class CommentAutoReplyService extends BaseRepositoryService<CommentAutoReplyEntity> {
  private readonly logger = new Logger(CommentAutoReplyService.name);

  constructor(
    @InjectRepository(CommentAutoReplyEntity)
    protected repository: EntityRepository<CommentAutoReplyEntity>,
    @InjectRepository(ScheduledPostEntity)
    private readonly postRepository: EntityRepository<ScheduledPostEntity>,
  ) {
    super(repository);
  }

  /**
   * The armed post behind a media id, or null.
   *
   * Null is the overwhelmingly common answer — most comments are on posts with
   * no rule, or on media we never published — and it is a silent, cheap no.
   */
  findArmedPost(igMediaId: string): Promise<ScheduledPostEntity | null> {
    return this.postRepository.findOne(
      {
        igMediaId,
        status: ScheduledPostStatus.PUBLISHED,
        autoReplyEnabled: true,
      },
      { populate: ['account', 'agency'] as never },
    );
  }

  /** Does this comment say the word the agency asked for? */
  matches(keyword: string | undefined, text: string): boolean {
    const needle = normalizeForMatch(keyword ?? '');
    if (!needle) return false;

    return normalizeForMatch(text).includes(needle);
  }

  /**
   * The agency's words plus the disclosure Meta requires at the start of an
   * automated conversation (engine doc §2). Appended here, not stored on the
   * post, so it cannot be edited away — and skipped if the agency happens to
   * have written it themselves, which would otherwise read as a stutter.
   */
  composeMessage(body: string): string {
    const text = body.trim();
    if (
      normalizeForMatch(text).includes(normalizeForMatch(AUTO_REPLY_DISCLOSURE))
    ) {
      return text;
    }

    return `${text}\n\n${AUTO_REPLY_DISCLOSURE}`;
  }

  /**
   * Take exclusive ownership of one comment, or report that it is already
   * spoken for.
   *
   * The unique index on `igCommentId` **is** the mechanism: the insert either
   * lands or violates, and a violation means another worker — or the same
   * webhook delivered twice, which Meta guarantees over 36 hours of retries —
   * already holds it. Checking first and inserting after would leave a window
   * two replicas can both walk through, and there is no way to unsend a DM.
   */
  async claim(
    post: ScheduledPostEntity,
    event: InstagramCommentEvent,
    messageText: string,
  ): Promise<CommentAutoReplyEntity | null> {
    const claim = this.repository.create({
      agency: post.agency,
      account: post.account,
      scheduledPost: post,
      igCommentId: event.igCommentId,
      igMediaId: event.igMediaId,
      commenterId: event.commenterId,
      commenterUsername: event.commenterUsername,
      messageText,
      status: CommentReplyStatus.PENDING,
    });

    try {
      await this.em.persistAndFlush(claim);
      return claim;
    } catch (err) {
      if (err instanceof UniqueConstraintViolationException) {
        // The unit of work still holds the rejected insert; clearing it keeps
        // the next flush on this job from retrying it.
        this.em.clear();
        this.logger.log(
          `Comment ${event.igCommentId} was already replied to; skipping.`,
        );
        return null;
      }

      throw err;
    }
  }

  async markSent(
    claim: CommentAutoReplyEntity,
    result: InstagramPrivateReplyResult,
  ): Promise<void> {
    claim.status = CommentReplyStatus.SENT;
    claim.sentAt = new Date();
    claim.recipientId = result.recipientId;
    claim.messageId = result.messageId;
    await this.em.persistAndFlush(claim);
  }

  async markUnknown(
    claim: CommentAutoReplyEntity,
    detail?: string,
  ): Promise<void> {
    claim.status = CommentReplyStatus.UNKNOWN;
    claim.failureDetail = detail;
    await this.em.persistAndFlush(claim);
  }

  /**
   * Record the refusal and **keep the row**. It stays as the claim, so a retried
   * delivery of the same comment does not get a second attempt at a DM that
   * Meta may in fact have accepted before failing to tell us.
   */
  async markFailed(
    claim: CommentAutoReplyEntity,
    detail?: string,
  ): Promise<void> {
    claim.status = CommentReplyStatus.FAILED;
    claim.failureDetail = detail;
    await this.em.persistAndFlush(claim);

    this.logger.warn(
      `Auto-reply to comment ${claim.igCommentId} failed: ${
        detail ?? 'no detail'
      }`,
    );
  }

  /**
   * Whether this account has room under Meta's 750/hour private-reply cap.
   * Counted from our own rows for the same reason the publish quota is: Meta's
   * counters lag behind what it has already accepted (`docs/e2-state.md`).
   */
  async hasHourlyCapacity(accountId: number): Promise<boolean> {
    const since = new Date(Date.now() - 60 * 60 * 1000);

    const used = await this.count({
      account: accountId,
      status: CommentReplyStatus.SENT,
      sentAt: { $gte: since },
    });

    return used < AUTO_REPLY_HOURLY_CAP;
  }

  /**
   * How many people each of these posts has answered — one grouped query for a
   * whole calendar month rather than a counter column that can drift out of
   * agreement with the rows it counts.
   */
  async sentCountsByPost(postIds: number[]): Promise<Map<number, number>> {
    const counts = new Map<number, number>();
    if (!postIds.length) return counts;

    const rows = await this.repository
      .createQueryBuilder('r')
      .select('r.scheduledPost')
      .addSelect(raw('count(*) as total'))
      .where({
        scheduledPost: { $in: postIds },
        status: CommentReplyStatus.SENT,
      })
      .groupBy('r.scheduledPost')
      .execute<{ scheduled_post_id: number; total: string }[]>();

    for (const row of rows) {
      counts.set(Number(row.scheduled_post_id), Number(row.total));
    }

    return counts;
  }
}
