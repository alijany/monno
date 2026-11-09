import { ProductCapabilitiesService } from 'src/product-capabilities/product-capabilities.service';
import { EntityRepository, raw } from '@mikro-orm/core';
import { InjectRepository } from '@mikro-orm/nestjs/mikro-orm.common';
import { Injectable, Logger } from '@nestjs/common';
import { AgencyEntity } from 'src/agency/agency.entity';
import { InstagramAccountEntity } from 'src/instagram/instagram-account.entity';
import { BaseRepositoryService } from 'src/libs/orm/orm.repository.service.base';
import { TourEntity } from 'src/tour/tour.entity';
import { PublishedMediaEntity } from './published-media.entity';
import { PublishAssetService } from './publish-asset.service';
import {
  ASSET_REPLACEABLE_FAILURE_REASONS,
  EDITABLE_POST_STATUSES,
  PUBLISH_CLAIM_TIMEOUT_MS,
  PUBLISH_DAILY_CAP,
  PUBLISH_DISPATCH_BATCH,
  PublishedMediaSource,
  PublishFailureReason,
  ScheduledPostStatus,
} from './publishing.constants';
import { ScheduledPostEntity } from './scheduled-post.entity';
import {
  CreateScheduledPostDto,
  UpdateScheduledPostDto,
} from './dtos/scheduled-post.dto';
import {
  CodedBadRequestException,
  CodedNotFoundException,
} from 'src/libs/error/error.exception.coded';

/**
 * A scheduled time this close to now is treated as "now" rather than rejected —
 * the clock in the composing browser is not our clock, and refusing a post
 * because the user took eight seconds to hit save is a bug, not a validation.
 */
const PAST_TOLERANCE_MS = 60 * 1000;

export interface PublishSuccess {
  igContainerId: string;
  igMediaId: string;
  permalink?: string;
}

/**
 * Owns planned posts: composing, rescheduling, withdrawing, and the state
 * transitions a publish attempt walks through.
 *
 * Deliberately knows nothing about Bull. The queue executes; this table
 * remembers (see {@link ScheduledPostEntity}). Keeping the two apart is what
 * makes the schedule survive a Redis that has been flushed, migrated, or —
 * as `docs/e2-state.md` records for the cache layer — quietly not there at all.
 */
@Injectable()
export class PublishingService extends BaseRepositoryService<ScheduledPostEntity> {
  private readonly logger = new Logger(PublishingService.name);

  constructor(
    @InjectRepository(ScheduledPostEntity)
    protected repository: EntityRepository<ScheduledPostEntity>,
    @InjectRepository(PublishedMediaEntity)
    private readonly publishedMediaRepository: EntityRepository<PublishedMediaEntity>,
    @InjectRepository(TourEntity)
    private readonly tourRepository: EntityRepository<TourEntity>,
    private readonly assets: PublishAssetService,
    private readonly availability: ProductCapabilitiesService,
  ) {
    super(repository);
  }

  // --- agency-facing ----------------------------------------------------

  /**
   * The agency's posts in a window, by slot. Ordered ascending because the
   * calendar reads forwards and a day cell lists its posts in the order they go
   * out.
   */
  async listForAgency(
    agencyId: number,
    range: { from?: Date; to?: Date } = {},
  ): Promise<ScheduledPostEntity[]> {
    const scheduledAt: Record<string, Date> = {};
    if (range.from) scheduledAt.$gte = range.from;
    if (range.to) scheduledAt.$lte = range.to;

    const [posts] = await this.findAll(
      {
        agency: agencyId,
        ...(Object.keys(scheduledAt).length ? { scheduledAt } : {}),
      },
      { orderBy: { scheduledAt: 'ASC' } },
    );

    return posts;
  }

  async getForAgencyOrThrow(
    agencyId: number,
    postId: number,
  ): Promise<ScheduledPostEntity> {
    const post = await this.findOne({ id: postId, agency: agencyId });
    if (!post) {
      throw new CodedNotFoundException(
        'publishing.post.not_found',
        'This post was not found.',
      );
    }
    return post;
  }

  async createForAgency(
    agency: AgencyEntity,
    account: InstagramAccountEntity,
    dto: CreateScheduledPostDto,
    file: Express.Multer.File,
  ): Promise<ScheduledPostEntity> {
    this.availability.assertInstagram();
    const scheduledAt = dto.publishNow
      ? new Date()
      : this.parseFutureSlot(dto.scheduledAt);

    const tour = dto.tourId
      ? await this.resolveOwnTour(agency.id, dto.tourId)
      : undefined;

    // Store the asset only once the rest of the request is known to be valid,
    // so a rejected compose does not leave an orphan object behind.
    const asset = await this.assets.store(file, agency.id);

    const post = this.repository.create({
      agency,
      account,
      tour,
      assetUrl: asset.url,
      assetKey: asset.key,
      caption: dto.caption,
      scheduledAt,
      status: ScheduledPostStatus.SCHEDULED,
      attemptCount: 0,
    });

    this.applyAutoReply(post, dto);

    await this.em.persistAndFlush(post);

    this.logger.log(
      `Agency ${agency.id} scheduled post ${
        post.id
      } for ${scheduledAt.toISOString()}`,
    );

    return post;
  }

  /**
   * Edit a post.
   *
   * Two different lifetimes are at work here, and conflating them would trap
   * the agency:
   *
   * - **Caption and slot** are only editable while draft/scheduled/failed. Once
   *   published they are Instagram's, not ours. (A failed post given a new time
   *   is the operator consenting to another attempt — the consent
   *   `docs/engine/e2-engagement-agent.md` §8 requires before anything retries.)
   * - **The auto-reply rule** stays editable for the whole life of the post,
   *   published included. It lives on our side, it answers comments that arrive
   *   for days afterwards, and a live post whose reply has a typo — or should
   *   stop replying altogether — must be fixable without deleting anything.
   *
   * Only a caption/slot edit re-arms the post; changing the auto-reply of a
   * published post must never put it back in the publish queue.
   */
  async updateForAgency(
    agencyId: number,
    postId: number,
    dto: UpdateScheduledPostDto,
  ): Promise<ScheduledPostEntity> {
    this.availability.assertInstagram();
    const post = await this.getForAgencyOrThrow(agencyId, postId);

    const editsContent =
      dto.caption !== undefined || dto.scheduledAt !== undefined;

    if (editsContent) {
      this.assertEligiblePlan(post);
      this.assertEditable(post);

      if (dto.caption !== undefined) {
        post.caption = dto.caption || undefined;
      }

      if (dto.scheduledAt !== undefined) {
        post.scheduledAt = this.parseFutureSlot(dto.scheduledAt);
      }

      this.rearm(post);
    }

    this.applyAutoReply(post, dto);

    await this.em.persistAndFlush(post);

    return post;
  }

  /**
   * Put a failed post back in the queue, now. The agency has read the failure
   * and asked for another attempt — that is the only way a failed post is ever
   * tried again.
   */
  async retryForAgency(
    agencyId: number,
    postId: number,
  ): Promise<ScheduledPostEntity> {
    this.availability.assertInstagram();
    const post = await this.getForAgencyOrThrow(agencyId, postId);
    this.assertEligiblePlan(post);

    if (post.status !== ScheduledPostStatus.FAILED) {
      throw new CodedBadRequestException(
        'publishing.post.retry_requires_failed',
        'Only failed posts can be sent again.',
      );
    }

    post.scheduledAt = new Date();
    this.rearm(post);
    await this.em.persistAndFlush(post);

    return post;
  }

  /**
   * Swap the image of a post Meta refused to fetch, keeping everything else.
   *
   * Only on a definite `failed` + `media_unreachable`: that is the one outcome
   * where the caption, the slot and the auto-reply are all still right and the
   * file is the only wrong part, and it is also the only state in which no
   * worker can still be reading the old URL. A replacement deliberately does
   * **not** clear the failure, move the slot or enqueue anything — re-arming
   * stays the explicit human act §8.1 requires, and the agency chooses it after
   * seeing the new image.
   */
  async replaceAssetForAgency(
    agencyId: number,
    postId: number,
    file: Express.Multer.File,
  ): Promise<ScheduledPostEntity> {
    this.availability.assertInstagram();
    const post = await this.getForAgencyOrThrow(agencyId, postId);
    this.assertEligiblePlan(post);

    if (
      post.status !== ScheduledPostStatus.FAILED ||
      !post.failureReason ||
      !ASSET_REPLACEABLE_FAILURE_REASONS.includes(post.failureReason)
    ) {
      throw new CodedBadRequestException(
        'publishing.post.image_swap_not_allowed',
        'The image can only be replaced when Instagram could not fetch this post’s image.',
      );
    }

    const previousKey = post.assetKey;
    const asset = await this.assets.store(file, agencyId);

    try {
      post.assetUrl = asset.url;
      post.assetKey = asset.key;
      await this.em.persistAndFlush(post);
    } catch (error) {
      // The row still points at the old object, so the one we just stored is
      // unreachable garbage. Drop it rather than leaving it paid for forever.
      await this.assets.discard(asset.key);
      throw error;
    }

    // Only once the row points elsewhere: discarding first would leave a post
    // referencing an object that no longer exists if the flush never landed.
    await this.assets.discard(previousKey);

    this.logger.log(`Agency ${agencyId} replaced the image of post ${postId}`);

    return post;
  }

  /**
   * Withdraw a post. Published posts are not removable here: the row is the
   * record that something went out, and this API variant cannot delete the
   * media anyway — offering a delete button would be a lie about what happens.
   */
  async removeForAgency(agencyId: number, postId: number): Promise<void> {
    const post = await this.getForAgencyOrThrow(agencyId, postId);

    if (post.status === ScheduledPostStatus.PUBLISHED) {
      throw new CodedBadRequestException(
        'publishing.post.published_not_deletable',
        'This post has been published and cannot be removed from the calendar.',
      );
    }

    if (post.status === ScheduledPostStatus.PUBLISHING) {
      throw new CodedBadRequestException(
        'publishing.post.publishing_in_progress_wait',
        'This post is publishing right now; wait until it finishes.',
      );
    }

    const assetKey = post.assetKey;
    await this.em.removeAndFlush(post);
    await this.assets.discard(assetKey);
  }

  /**
   * Posts we published on this account in the trailing 24h — the real guard
   * against Meta's 100/day cap, because `content_publishing_limit` lags behind
   * confirmed publishes (`docs/e2-state.md`).
   */
  publishedCountLast24h(accountId: number): Promise<number> {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);

    return this.count({
      account: accountId,
      status: ScheduledPostStatus.PUBLISHED,
      publishedAt: { $gte: since },
    });
  }

  // --- publish lifecycle ------------------------------------------------

  /**
   * Take exclusive ownership of a post, or report that someone else already
   * has it. The status guard inside the UPDATE is the whole mechanism: two API
   * replicas can tick at the same second and only one will see `1` row
   * affected. Without it, both publish — and with no delete endpoint on this
   * API variant, the duplicate is permanent and public.
   */
  async claim(postId: number): Promise<boolean> {
    if (!this.availability.instagram) return false;
    const affected = await this.em.nativeUpdate(
      ScheduledPostEntity,
      {
        id: postId,
        status: ScheduledPostStatus.SCHEDULED,
        created_at: { $gte: this.availability.instagramActivatedAt },
      },
      {
        status: ScheduledPostStatus.PUBLISHING,
        claimedAt: new Date(),
        updated_at: new Date(),
        attemptCount: raw('attempt_count + 1'),
      },
    );

    return affected === 1;
  }

  /**
   * Hand a claimed post back to its slot.
   *
   * The mirror image of {@link claim}, and guarded the same way: only a row
   * still in `PUBLISHING` is released, so a worker that has already moved it to
   * published or failed cannot be undone by a late release.
   *
   * `attemptCount` is deliberately **not** decremented. It is a record of how
   * many times we tried, not of how many failures the agency caused, and the
   * transport-attempt cap counts on it to stop an endlessly retried post.
   *
   * Only safe for an attempt that provably never reached Meta — a released post
   * is published again by the next dispatcher tick, and on this API variant a
   * duplicate post cannot be deleted.
   */
  async releaseClaim(postId: number): Promise<boolean> {
    const affected = await this.em.nativeUpdate(
      ScheduledPostEntity,
      { id: postId, status: ScheduledPostStatus.PUBLISHING },
      {
        status: ScheduledPostStatus.SCHEDULED,
        claimedAt: null,
        updated_at: new Date(),
      },
    );

    return affected === 1;
  }

  /** Ids of posts whose slot has arrived, oldest first. */
  async findDueIds(limit = PUBLISH_DISPATCH_BATCH): Promise<number[]> {
    if (!this.availability.instagram) return [];
    const [due] = await this.findAll(
      {
        status: ScheduledPostStatus.SCHEDULED,
        scheduledAt: { $lte: new Date() },
        created_at: { $gte: this.availability.instagramActivatedAt },
      },
      { orderBy: { scheduledAt: 'ASC' }, limit },
    );

    return due.map((post) => post.id);
  }

  async markPublished(
    post: ScheduledPostEntity,
    result: PublishSuccess,
  ): Promise<void> {
    post.status = ScheduledPostStatus.PUBLISHED;
    post.igContainerId = result.igContainerId;
    post.igMediaId = result.igMediaId;
    post.permalink = result.permalink;
    post.publishedAt = new Date();
    post.failureReason = undefined;
    post.failureDetail = undefined;
    post.failedAt = undefined;

    await this.em.persistAndFlush(post);
    await this.recordPublishedMedia(post);
  }

  async markFailed(
    post: ScheduledPostEntity,
    reason: PublishFailureReason,
    detail?: string,
  ): Promise<void> {
    post.status = ScheduledPostStatus.FAILED;
    post.failureReason = reason;
    post.failureDetail = detail;
    post.failedAt = new Date();

    await this.em.persistAndFlush(post);

    this.logger.warn(
      `Post ${post.id} failed (${reason}): ${detail ?? 'no detail'}`,
    );
  }

  /**
   * The media→tour mapping that gives the engagement agent tier-1 context
   * (`docs/engine/e2-engagement-agent.md` §7). Written even for free-form posts
   * — with a null tour — because the resolver still needs to know this media is
   * ours and which account it belongs to.
   *
   * Upserted on `igMediaId`: a row already there means this media was recorded
   * before, and one media must never yield two answers.
   */
  private async recordPublishedMedia(post: ScheduledPostEntity): Promise<void> {
    if (!post.igMediaId) return;

    const existing = await this.publishedMediaRepository.findOne({
      igMediaId: post.igMediaId,
    });

    if (existing) {
      existing.tour = post.tour;
      existing.permalink = post.permalink;
      existing.scheduledPost = post;
      await this.em.persistAndFlush(existing);
      return;
    }

    const media = this.publishedMediaRepository.create({
      agency: post.agency,
      account: post.account,
      igMediaId: post.igMediaId,
      permalink: post.permalink,
      tour: post.tour,
      scheduledPost: post,
      source: PublishedMediaSource.PLANNER,
      caption: post.caption,
      publishedAt: post.publishedAt ?? new Date(),
    });

    await this.em.persistAndFlush(media);
  }

  /**
   * Posts whose worker died mid-attempt.
   *
   * These are **not** retried. An attempt that stopped after `media_publish`
   * may well have produced a live post, and re-running it would duplicate
   * something we cannot delete. So the claim is converted into a loud failure
   * that tells the agency to look at their Instagram before re-arming it —
   * an honest "unknown" beats a confident wrong answer in either direction.
   */
  async reapInterruptedClaims(): Promise<number> {
    const cutoff = new Date(Date.now() - PUBLISH_CLAIM_TIMEOUT_MS);

    const [stuck] = await this.findAll({
      status: ScheduledPostStatus.PUBLISHING,
      claimedAt: { $lte: cutoff },
    });

    for (const post of stuck) {
      await this.markFailed(
        post,
        PublishFailureReason.INTERRUPTED,
        'The publish attempt was interrupted. Check the account on Instagram before trying again — it may already be live.',
      );
    }

    return stuck.length;
  }

  /** Atomic, idempotent quarantine. No attempts, sends or notifications are invented. */
  async reconcileAvailability(postId?: number): Promise<void> {
    const excluded = this.availability.instagram
      ? { created_at: { $lt: this.availability.instagramActivatedAt } }
      : {};
    const scope = {
      ...excluded,
      ...(postId === undefined ? {} : { id: postId }),
    };
    const now = new Date();
    await this.em.nativeUpdate(
      ScheduledPostEntity,
      {
        ...scope,
        status: {
          $in: [ScheduledPostStatus.DRAFT, ScheduledPostStatus.SCHEDULED],
        },
        attemptCount: 0,
      },
      {
        status: ScheduledPostStatus.FAILED,
        failureReason: PublishFailureReason.FEATURE_DISABLED,
        failureDetail:
          'Instagram was unavailable for this plan. Create a new post after activation.',
        failedAt: now,
        updated_at: now,
      },
    );
    // Claimed or previously attempted rows may have reached Meta. Preserve that uncertainty.
    await this.em.nativeUpdate(
      ScheduledPostEntity,
      {
        ...scope,
        $or: [
          { status: ScheduledPostStatus.PUBLISHING },
          { status: ScheduledPostStatus.SCHEDULED, attemptCount: { $gt: 0 } },
        ],
      },
      {
        status: ScheduledPostStatus.FAILED,
        failureReason: PublishFailureReason.INTERRUPTED,
        failureDetail:
          'The publish outcome is unknown. Check Instagram before composing a new post.',
        failedAt: now,
        updated_at: now,
      },
    );
  }

  private assertEligiblePlan(post: ScheduledPostEntity): void {
    if (!this.availability.isEligibleInstagramPlan(post.created_at)) {
      throw new CodedBadRequestException(
        'publishing.post.before_activation',
        'This plan predates Instagram activation. Create a new post; check Instagram first if an earlier attempt was interrupted.',
      );
    }
  }

  // --- helpers ----------------------------------------------------------

  /** Clears the previous attempt's outcome so a re-armed post reads clean. */
  private rearm(post: ScheduledPostEntity): void {
    post.status = ScheduledPostStatus.SCHEDULED;
    post.failureReason = undefined;
    post.failureDetail = undefined;
    post.failedAt = undefined;
    post.claimedAt = undefined;
  }

  /**
   * Apply the auto-reply fields, and refuse to arm a rule that cannot fire.
   *
   * An enabled rule with no keyword or no message is the worst possible state:
   * the panel would show "replying automatically", the agency would put "comment
   * INFO" in their caption, and nothing would ever answer. Validated here rather
   * than in the DTO because the requirement is conditional on the toggle — and
   * the toggle can arrive on its own, on a post that already has both fields.
   */
  private applyAutoReply(
    post: ScheduledPostEntity,
    dto: {
      autoReplyEnabled?: boolean;
      autoReplyKeyword?: string;
      autoReplyMessage?: string;
    },
  ): void {
    if (dto.autoReplyKeyword !== undefined) {
      post.autoReplyKeyword = dto.autoReplyKeyword.trim() || undefined;
    }

    if (dto.autoReplyMessage !== undefined) {
      post.autoReplyMessage = dto.autoReplyMessage.trim() || undefined;
    }

    if (dto.autoReplyEnabled !== undefined) {
      post.autoReplyEnabled = dto.autoReplyEnabled;
    }

    if (!post.autoReplyEnabled) return;

    if (!post.autoReplyKeyword) {
      throw new CodedBadRequestException(
        'publishing.auto_reply.keyword_required',
        'For an auto-reply, write the keyword the audience has to comment.',
      );
    }

    if (!post.autoReplyMessage) {
      throw new CodedBadRequestException(
        'publishing.auto_reply.message_required',
        'For an auto-reply, write the message that will be sent to the audience.',
      );
    }
  }

  private assertEditable(post: ScheduledPostEntity): void {
    if (!EDITABLE_POST_STATUSES.includes(post.status)) {
      const published = post.status === ScheduledPostStatus.PUBLISHED;
      throw new CodedBadRequestException(
        published
          ? 'publishing.post.published_not_editable'
          : 'publishing.post.publishing_in_progress',
        published
          ? 'This post has been published and can no longer be edited.'
          : 'This post is publishing right now.',
      );
    }
  }

  private parseFutureSlot(value?: string): Date {
    if (!value) {
      throw new CodedBadRequestException(
        'publishing.schedule.time_required',
        'Select a publish time.',
      );
    }

    const slot = new Date(value);
    if (Number.isNaN(slot.getTime())) {
      throw new CodedBadRequestException(
        'publishing.schedule.time_invalid',
        'The publish time is not valid.',
      );
    }

    if (slot.getTime() < Date.now() - PAST_TOLERANCE_MS) {
      throw new CodedBadRequestException(
        'publishing.schedule.time_past',
        'The publish time must be in the future.',
      );
    }

    return slot;
  }

  /**
   * A tour may only be linked by the agency that owns it. There is no
   * agency-facing tour list yet (E4-4), so this is the only thing standing
   * between the field and someone else's catalogue.
   */
  private async resolveOwnTour(
    agencyId: number,
    tourId: number,
  ): Promise<TourEntity> {
    const tour = await this.tourRepository.findOne({
      id: tourId,
      agency: agencyId,
    });

    if (!tour) {
      throw new CodedBadRequestException(
        'publishing.tour.not_owned',
        'This tour is not in your list of tours.',
      );
    }

    return tour;
  }

  /** Exposed for the panel's quota display. */
  get dailyCap(): number {
    return PUBLISH_DAILY_CAP;
  }
}
