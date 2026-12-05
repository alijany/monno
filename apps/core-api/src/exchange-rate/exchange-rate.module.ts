import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';
import { ExchangeRateEntity } from './exchange-rate.entity';
import { ExchangeRateService } from './exchange-rate.service';

/**
 * Toman rates for foreign-currency tour prices
 * (docs/engine/tour-variants-and-pricing.md §Mixed-currency prices). Imports
 * no domain module, so tours, offers and orders can all depend on it.
 */
@Module({
  imports: [MikroOrmModule.forFeature([ExchangeRateEntity])],
  providers: [ExchangeRateService],
  exports: [ExchangeRateService],
})
export class ExchangeRateModule {}
