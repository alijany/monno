import { ProductCapabilitiesService } from 'src/product-capabilities/product-capabilities.service';
import { CreateRequestContext, MikroORM } from '@mikro-orm/core';
import { InjectQueue } from '@nestjs/bull';
import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Queue } from 'bull';
import { PUBLISH_POST_QUEUE } from './publishing.constants';
import { PublishingService } from './publishing.service';

export interface PublishPostJob {
  postId: number;
}

/**
 * Turns "it is time" into "a worker has this post".
 *
 * Instagram's API has **no native scheduling** (`docs/engine/e2-engagement-agent.md`
 * §2) — the scheduler is the product. The obvious build is one Bull delayed job
 * per post, and this deliberately is not that: a post planned three weeks out
 * would then live in Redis for three weeks, and any flush, eviction or
 * migration would drop it with no trace. Postgres holds the schedule; this tick
 * reads it once a minute and hands due posts to the queue for execution.
 *
 * Minute granularity is the right resolution for a content calendar — nobody
 * plans a post to the second — and it means a restart costs at most one tick.
 */
@Injectable()
export class PublishingDispatcher implements OnApplicationBootstrap {
  private readonly logger = new Logger(PublishingDispatcher.name);

  constructor(
    // Required by @CreateRequestContext: cron runs outside the HTTP lifecycle.
    private readonly orm: MikroORM,
    @InjectQueue(PUBLISH_POST_QUEUE)
    private readonly queue: Queue<PublishPostJob>,
    private readonly posts: PublishingService,
    private readonly availability: ProductCapabilitiesService,
  ) {}

  @CreateRequestContext()
  async onApplicationBootstrap(): Promise<void> {
    await this.posts.reconcileAvailability();
  }

  @Cron(CronExpression.EVERY_MINUTE)
  @CreateRequestContext()
  async tick(): Promise<void> {
    await this.posts.reconcileAvailability();
    if (!this.availability.instagram) return;

    const reaped = await this.posts.reapInterruptedClaims();
    if (reaped) {
      this.logger.warn(`Reaped ${reaped} interrupted publish claim(s).`);
    }

    const dueIds = await this.posts.findDueIds();
    if (!dueIds.length) return;

    let dispatched = 0;
    for (const postId of dueIds) {
      if (await this.claimAndEnqueue(postId)) dispatched++;
    }

    this.logger.log(`Dispatched ${dispatched}/${dueIds.length} due post(s).`);
  }

  /**
   * Claim a post and hand it to the queue.
   *
   * If the enqueue fails the claim is released, because at that point nothing
   * was attempted and leaving the row in `publishing` would strand it until the
   * reaper called it interrupted — reporting a failure that never happened.
   * Returns false when someone else already claimed it.
   */
  async claimAndEnqueue(postId: number): Promise<boolean> {
    await this.posts.reconcileAvailability(postId);
    this.availability.assertInstagram();
    if (!(await this.posts.claim(postId))) return false;

    try {
      await this.queue.add(
        { postId },
        {
          // No queue-level retries: everything past `media_publish` is
          // unrepeatable, and a failed post is re-armed by a person, not by a
          // backoff timer (docs/engine/e2-engagement-agent.md §8).
          attempts: 1,
          removeOnComplete: true,
        },
      );
      return true;
    } catch (err) {
      await this.posts.releaseClaim(postId);
      this.logger.error(
        `Could not enqueue post ${postId}; claim released: ${
          (err as Error).message
        }`,
      );
      return false;
    }
  }
}
