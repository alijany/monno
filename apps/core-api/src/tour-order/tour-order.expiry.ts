import { CreateRequestContext, MikroORM } from '@mikro-orm/core';
import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { TourOrderService } from './tour-order.service';

/**
 * Ends unpaid checkouts and quotes at their deadline, every minute. The order
 * rows are the truth: a missed tick only delays an expiry, and each order is
 * re-checked under its own lock, so a run that overlaps a cancel or another
 * run changes nothing twice.
 */
@Injectable()
export class TourOrderExpiry {
  private readonly logger = new Logger(TourOrderExpiry.name);

  constructor(
    // Required by @CreateRequestContext: cron runs outside HTTP.
    private readonly orm: MikroORM,
    private readonly orders: TourOrderService,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  @CreateRequestContext()
  async tick(): Promise<void> {
    try {
      const expired = await this.orders.expireDue();
      if (expired) this.logger.log(`Expired ${expired} unpaid tour orders.`);
    } catch (error) {
      this.logger.warn(`Tour order expiry failed: ${(error as Error).message}`);
    }
  }
}
