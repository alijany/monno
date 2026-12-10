import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';
import { AgencyModule } from 'src/agency/agency.module';
import { NotificationModule } from 'src/notification/notification.module';
import { PartnerModule } from 'src/partner/partner.module';
import { PaymentModule } from 'src/payment/payment.module';
import { ExchangeRateModule } from 'src/exchange-rate/exchange-rate.module';
import { TourOrderAdminController } from './tour-order.admin.controller';
import { TourOrderAgencyController } from './tour-order.agency.controller';
import { TourOrderController } from './tour-order.controller';
import { TourOrderPartnerController } from './tour-order.partner.controller';
import {
  TourOrderEntity,
  TourOrderTransitionEntity,
} from './tour-order.entity';
import { TourOrderExpiry } from './tour-order.expiry';
import { TourOrderService } from './tour-order.service';

/**
 * Tour bookings (E10-7, docs/engine/partner-sales.md §Bookings). Depends on
 * the agency module for the scoped guards and the notifier, and on the
 * partner module for `resolveForOrder` and the approved-partner check, on the payment core for the
 * `tour_order` payable and its settlement handler (brief 034), and on the
 * notification module for the platform admins a refund is sent to. The tour module reads held seats from
 * the table only (`tour-order.seats.ts`), so no module edge points back here.
 */
@Module({
  imports: [
    MikroOrmModule.forFeature([TourOrderEntity, TourOrderTransitionEntity]),
    AgencyModule,
    PartnerModule,
    PaymentModule,
    NotificationModule,
    // Foreign and mixed-currency prices are charged in toman at current rates.
    ExchangeRateModule,
  ],
  // The agency and admin controllers first, so each prefix is matched as its own.
  controllers: [
    TourOrderAgencyController,
    TourOrderAdminController,
    TourOrderPartnerController,
    TourOrderController,
  ],
  providers: [TourOrderService, TourOrderExpiry],
  exports: [TourOrderService],
})
export class TourOrderModule {}
