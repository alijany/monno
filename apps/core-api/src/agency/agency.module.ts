import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';
import { AgencyChannelEntity } from './agency-channel.entity';
import { AgencyController } from './agency.controller';
import { AgencyEntity } from './agency.entity';
import { AgencyMeController } from './agency.me.controller';
import { AgencyService } from './agency.service';

/**
 * Travel agencies and their content channels (website/telegram/...), with
 * explicit opt-in consent per channel. Minimal for Phase 1 M1; the B2B
 * panel epics (E4) grow it later.
 */
@Module({
  imports: [MikroOrmModule.forFeature([AgencyEntity, AgencyChannelEntity])],
  providers: [AgencyService],
  // AgencyMeController first: `/agencies/me` must match before `/agencies/:id`.
  controllers: [AgencyMeController, AgencyController],
  exports: [AgencyService],
})
export class AgencyModule {}
