import { InjectQueue } from '@nestjs/bull';
import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import type { Queue } from 'bull';
import { PAYMENT_QUEUE, PaymentJob } from './payment.constants';

/** How often each sweep runs even when nothing kicked it. */
const SWEEP_EVERY_MS = 30_000;

/**
 * Wakes the payment workers. PostgreSQL rows are the source of truth — every
 * job is a sweep over due rows — so a lost or duplicated job only changes
 * *when* work happens, never *whether*. `kick` runs a sweep right after a
 * commit; the repeatable sweeps are the safety net after a crash or restart.
 */
@Injectable()
export class PaymentJobs implements OnApplicationBootstrap {
  private readonly logger = new Logger(PaymentJobs.name);

  constructor(@InjectQueue(PAYMENT_QUEUE) private readonly queue: Queue) {}

  async onApplicationBootstrap() {
    for (const job of Object.values(PaymentJob)) {
      await this.queue.add(
        job,
        {},
        {
          jobId: `sweep:${job}`,
          repeat: { every: SWEEP_EVERY_MS },
          removeOnComplete: true,
          removeOnFail: true,
        },
      );
    }
  }

  /** Never throws: a failed enqueue is covered by the next sweep. */
  async kick(job: PaymentJob): Promise<void> {
    try {
      await this.queue.add(
        job,
        {},
        { removeOnComplete: true, removeOnFail: true },
      );
    } catch (error) {
      this.logger.warn(`Could not enqueue ${job}: ${(error as Error).message}`);
    }
  }
}
