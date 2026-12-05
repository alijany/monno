import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';
import { AgencyModule } from 'src/agency/agency.module';
import { ExchangeRateModule } from 'src/exchange-rate/exchange-rate.module';
import { TourModule } from 'src/tour/tour.module';
import { PartnerOfferController } from './partner-offer.controller';
import { PartnerOfferEntity } from './partner-offer.entity';
import { PartnerOfferService } from './partner-offer.service';

/**
 * Agency offers to sales partners (E10-2). Depends on the tour module for the
 * agency-scoped tour lookup; the tour module reads offers for the my-tours
 * list by entity only, so the edge stays one-way.
 */
@Module({
  imports: [
    MikroOrmModule.forFeature([PartnerOfferEntity]),
    // For `AgencyService`, which the agency-scoped guards inject.
    AgencyModule,
    TourModule,
    // A foreign or mixed-currency price is eligible while it converts to toman.
    ExchangeRateModule,
  ],
  controllers: [PartnerOfferController],
  providers: [PartnerOfferService],
})
export class PartnerOfferModule {}
