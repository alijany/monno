import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';
import { ExchangeRateModule } from 'src/exchange-rate/exchange-rate.module';
import { PartnerModule } from 'src/partner/partner.module';
import { PartnerSelectionController } from './partner-selection.controller';
import { PartnerSelectionEntity } from './partner-selection.entity';
import { PartnerSelectionService } from './partner-selection.service';

/**
 * What approved partners promote (E10-3). Depends on the partner module for
 * the approved-caller check; reads offers and tours by entity, with the
 * listing rule from `partner-offer.listing.ts`, so no module depends back.
 */
@Module({
  imports: [
    MikroOrmModule.forFeature([PartnerSelectionEntity]),
    PartnerModule,
    // Partner earnings on foreign and mixed-currency prices are in toman.
    ExchangeRateModule,
  ],
  controllers: [PartnerSelectionController],
  providers: [PartnerSelectionService],
})
export class PartnerSelectionModule {}
