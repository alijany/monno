import { CreateRequestContext, MikroORM } from '@mikro-orm/core';
import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { TourOrderService } from './tour-order.service';

/**
 * Every minute: ends unpaid checkouts and quotes at their deadline, queues the
 * refund for paid immediate bookings the agency did not confirm in time, and
 * sends the paid notifications the settlement handler cannot. The order rows
 * are the truth: a missed tick only delays these, and each order is re-checked
 * under its own lock, so a run that overlaps another changes nothing twice.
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
    try {
      const ended = await this.orders.expireFinalDecisions();
      if (ended) {
        this.logger.log(`Queued refunds for ${ended} unconfirmed paid orders.`);
      }
    } catch (error) {
      this.logger.warn(
        `Tour order final-decision timeout failed: ${(error as Error).message}`,
      );
    }
    try {
      await this.orders.notifyPaid();
    } catch (error) {
      this.logger.warn(
        `Tour order paid notifications failed: ${(error as Error).message}`,
      );
    }
  }
}
