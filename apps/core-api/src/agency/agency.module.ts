import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';
import { InstagramAccountEntity } from 'src/instagram/instagram-account.entity';
import { TourEntity } from 'src/tour/tour.entity';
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
  // InstagramAccountEntity and TourEntity are registered (not their modules
  // imported) so the review queue can read connection state and the website card
  // its tour count — InstagramModule already depends on this one, and entity
  // registration provides a repository without creating a module edge.
  imports: [
    MikroOrmModule.forFeature([
      AgencyEntity,
      AgencyChannelEntity,
      InstagramAccountEntity,
      TourEntity,
    ]),
  ],
  providers: [AgencyService],
  // AgencyMeController first: `/agencies/me` must match before `/agencies/:id`.
  controllers: [AgencyMeController, AgencyController],
  exports: [AgencyService],
})
export class AgencyModule {}
