import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';
import { AgencyModule } from 'src/agency/agency.module';
import { PartnerModule } from 'src/partner/partner.module';
import { TourOrderAgencyController } from './tour-order.agency.controller';
import { TourOrderController } from './tour-order.controller';
import {
  TourOrderEntity,
  TourOrderTransitionEntity,
} from './tour-order.entity';
import { TourOrderExpiry } from './tour-order.expiry';
import { TourOrderService } from './tour-order.service';

/**
 * Tour bookings (E10-7, docs/engine/partner-sales.md §Bookings). Depends on
 * the agency module for the scoped guards and the notifier, and on the
 * partner module for `resolveForOrder`. The tour module reads held seats from
 * the table only (`tour-order.seats.ts`), so no module edge points back here.
 */
@Module({
  imports: [
    MikroOrmModule.forFeature([TourOrderEntity, TourOrderTransitionEntity]),
    AgencyModule,
    PartnerModule,
  ],
  // The agency controller first, so `agency` is matched as its own prefix.
  controllers: [TourOrderAgencyController, TourOrderController],
  providers: [TourOrderService, TourOrderExpiry],
  // Brief 034 registers the `tour_order` payable handler against this.
  exports: [TourOrderService],
})
export class TourOrderModule {}
