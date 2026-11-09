import { ProductCapabilitiesService } from 'src/product-capabilities/product-capabilities.service';
import { CreateRequestContext, MikroORM } from '@mikro-orm/core';
import { Process, Processor } from '@nestjs/bull';
import { Logger } from '@nestjs/common';
import { Job } from 'bull';
import { AgencyNotifier } from 'src/agency/agency.notifier';
import { AgencyStatus } from 'src/agency/agency.constants';
import { InstagramAccountStatus } from 'src/instagram/instagram.constants';
import { InstagramAccountService } from 'src/instagram/instagram.account.service';
import {
  InstagramPublishError,
  InstagramPublishService,
  PublishStage,
} from 'src/instagram/instagram.publish.service';
import { SmsTemplate } from 'src/libs/i18n/i18n.templates.sms';
import { OutboundTransportError } from 'src/libs/outbound/outbound.error.transport';
import { NotificationEvent } from 'src/notification/notification.constants';
import { PublishPostJob } from './publishing.dispatcher';
import {
  PUBLISH_DAILY_CAP,
  PUBLISH_MAX_TRANSPORT_ATTEMPTS,
  PUBLISH_POST_QUEUE,
  PublishFailureReason,
  ScheduledPostStatus,
} from './publishing.constants';
import { PublishingService } from './publishing.service';
import { ScheduledPostEntity } from './scheduled-post.entity';

/** Meta signals a dead or withdrawn token through OAuth errors, whatever the step. */
const TOKEN_ERROR =
  /OAuthException|"code":\s*190|access token|session has expired/i;

/** A container that failed because Meta could not take the image at its URL. */
const MEDIA_ERROR =
  /image_url|media[_ ]?url|fetch|download|unsupported|aspect ratio|resolution|"code":\s*(9004|2207)/i;

/**
 * Runs one claimed post: token → quota → container → poll → publish → record.
 *
 * Everything here assumes the row was already claimed by the dispatcher, so
 * this worker owns it exclusively. It never claims, never retries, and never
 * re-queues: on this API variant a published post cannot be deleted, so a
 * second attempt on an attempt with an unknown outcome is the one mistake that
 * cannot be walked back.
 */
@Processor(PUBLISH_POST_QUEUE)
export class PublishingProcessor {
  private readonly logger = new Logger(PublishingProcessor.name);

  constructor(
    // Required by @CreateRequestContext: Bull runs outside the HTTP lifecycle.
    private readonly orm: MikroORM,
    private readonly posts: PublishingService,
    private readonly accounts: InstagramAccountService,
    private readonly publisher: InstagramPublishService,
    /**
     * Resolves the agency's audience — the owner is a membership row rather
     * than a column — and swallows its own failures.
     */
    private readonly notifier: AgencyNotifier,
    private readonly availability: ProductCapabilitiesService,
  ) {}

  @Process()
  @CreateRequestContext()
  async handle(job: Job<PublishPostJob>): Promise<void> {
    const { postId } = job.data;
    await this.posts.reconcileAvailability(postId);
    if (!this.availability.instagram) return;

    const post = await this.posts.findOne(
      { id: postId },
      { populate: ['account', 'agency', 'tour'] as never },
    );

    if (!post) {
      this.logger.warn(`Post ${postId} vanished before publishing; skipping.`);
      return;
    }

    if (!this.availability.isEligibleInstagramPlan(post.created_at)) return;

    // The claim is the permission slip. Anything else means this job is a
    // duplicate or a leftover, and publishing again would be the unrecoverable
    // mistake this whole design exists to prevent.
    if (post.status !== ScheduledPostStatus.PUBLISHING) {
      this.logger.warn(
        `Post ${postId} is ${post.status}, not a live claim; skipping.`,
      );
      return;
    }

    // A suspended agency does not publish (§2.10). Checked here rather than in
    // the dispatcher's query so the post reaches a definite `failed` state with
    // a reason the planner can explain, instead of silently staying due and
    // being reconsidered every minute for the length of the suspension.
    if (post.agency.status === AgencyStatus.SUSPENDED) {
      await this.fail(
        post.id,
        PublishFailureReason.AGENCY_SUSPENDED,
        `Agency ${post.agency.id} is suspended.`,
      );
      return;
    }

    if (post.account.status !== InstagramAccountStatus.CONNECTED) {
      await this.fail(
        post.id,
        PublishFailureReason.NO_CONNECTION,
        `Account @${post.account.username} is ${post.account.status}.`,
      );
      return;
    }

    let token: string;
    try {
      token = this.accounts.getAccessTokenForCapability(
        post.account,
        'publishing',
      );
    } catch (err) {
      await this.fail(
        post.id,
        PublishFailureReason.NO_CONNECTION,
        (err as Error).message,
      );
      return;
    }

    const publishedToday = await this.posts.publishedCountLast24h(
      post.account.id,
    );
    if (publishedToday >= PUBLISH_DAILY_CAP) {
      await this.fail(
        post.id,
        PublishFailureReason.QUOTA_EXCEEDED,
        `${publishedToday}/${PUBLISH_DAILY_CAP} posts published in the last 24h.`,
      );
      return;
    }

    try {
      const result = await this.publisher.publishImage(
        token,
        post.assetUrl,
        post.caption,
      );

      await this.posts.markPublished(post, {
        igContainerId: result.containerId,
        igMediaId: result.igMediaId,
        permalink: result.permalink,
      });

      this.logger.log(
        `Post ${post.id} published as ${result.igMediaId} for agency ${post.agency.id}`,
      );
    } catch (err) {
      if (err instanceof OutboundTransportError) {
        await this.handleTransportFailure(post, err);
        return;
      }

      const detail =
        err instanceof InstagramPublishError
          ? err.detail ?? err.message
          : (err as Error).message;

      await this.fail(post.id, this.classify(err), detail);
    }
  }

  /**
   * The request never got an answer, so the question is not *why Meta refused*
   * but *whether Meta ever saw it*.
   *
   * `connect` — the proxy handshake, DNS, TCP or TLS failed and nothing was
   * written — is the only case where re-arming is safe, so the claim goes back
   * to `SCHEDULED` and the minutely dispatcher picks it up again. No
   * notification fires: from the agency's side the post is still simply due,
   * and telling them about a blip they cannot act on is noise.
   *
   * `inflight` is unknowable, and this API variant has no delete endpoint. It
   * takes the same route as a dead worker: a definite failure that asks a
   * person to look at Instagram before re-arming.
   *
   * The cap is what stops a dead proxy re-queueing the same post forever
   * without ever telling anyone.
   */
  private async handleTransportFailure(
    post: ScheduledPostEntity,
    err: OutboundTransportError,
  ): Promise<void> {
    if (err.phase === 'inflight') {
      await this.fail(
        post.id,
        PublishFailureReason.INTERRUPTED,
        'The connection dropped after the request was sent, so we could not read the outcome. Check the account on Instagram before trying again — it may already be live.',
      );
      return;
    }

    if (post.attemptCount >= PUBLISH_MAX_TRANSPORT_ATTEMPTS) {
      await this.fail(
        post.id,
        PublishFailureReason.PROXY_UNAVAILABLE,
        `Could not reach Instagram on ${post.attemptCount} attempts: ${err.message}`,
      );
      return;
    }

    const released = await this.posts.releaseClaim(post.id);

    this.logger.warn(
      `Post ${post.id}: outbound connect failure on attempt ${
        post.attemptCount
      }/${PUBLISH_MAX_TRANSPORT_ATTEMPTS}; ${
        released ? 'returned to its slot' : 'claim was no longer live'
      } (${err.message})`,
    );
  }

  /**
   * Turn a transport error into something the panel can act on. The verbatim
   * detail is stored either way — this only decides which sentence the agency
   * reads and whether it points at their connection, their quota or their image.
   */
  private classify(err: unknown): PublishFailureReason {
    if (!(err instanceof InstagramPublishError)) {
      return PublishFailureReason.UNKNOWN;
    }

    const detail = `${err.detail ?? ''} ${err.message}`;

    if (TOKEN_ERROR.test(detail)) return PublishFailureReason.TOKEN_INVALID;

    const byStage: Record<PublishStage, PublishFailureReason> = {
      quota: PublishFailureReason.QUOTA_EXCEEDED,
      container: MEDIA_ERROR.test(detail)
        ? PublishFailureReason.MEDIA_UNREACHABLE
        : PublishFailureReason.CONTAINER_FAILED,
      poll: MEDIA_ERROR.test(detail)
        ? PublishFailureReason.MEDIA_UNREACHABLE
        : PublishFailureReason.CONTAINER_FAILED,
      publish: PublishFailureReason.PUBLISH_REJECTED,
    };

    return byStage[err.stage] ?? PublishFailureReason.UNKNOWN;
  }

  /**
   * Record the failure and tell the agency. A post that quietly didn't go out
   * is worse than one that failed noisily — the whole promise of a planner is
   * that you can stop watching it.
   */
  private async fail(
    postId: number,
    reason: PublishFailureReason,
    detail?: string,
  ): Promise<void> {
    const post = await this.posts.findOne(
      { id: postId },
      { populate: ['agency'] as never },
    );
    if (!post) return;

    await this.posts.markFailed(post, reason, detail);

    // The owner alone: a member can see the failure on the calendar, and posts
    // do not record who scheduled them, so there is nobody more specific to
    // tell. The notifier owns resolving them and never throws — a failed
    // notification must not mask the failure it was reporting.
    await this.notifier.notifyOwner(
      post.agency.id,
      NotificationEvent.SCHEDULED_POST_FAILED,
      {
        message:
          'Your scheduled Instagram post could not be published. Open the publishing calendar to see why and try again.',
        link: '/dashboard/planner',
        escalate: true,
        sms: { template: SmsTemplate.SCHEDULED_POST_FAILED, params: {} },
        priority: 'high',
        metadata: { postId, reason },
      },
    );
  }
}
