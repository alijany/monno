import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';
import { InstagramAccountEntity } from 'src/instagram/instagram-account.entity';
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
  // InstagramAccountEntity is registered (not its module imported) so the review
  // queue can read connection state without a cycle — InstagramModule already
  // depends on this one.
  imports: [
    MikroOrmModule.forFeature([
      AgencyEntity,
      AgencyChannelEntity,
      InstagramAccountEntity,
    ]),
  ],
  providers: [AgencyService],
  // AgencyMeController first: `/agencies/me` must match before `/agencies/:id`.
  controllers: [AgencyMeController, AgencyController],
  exports: [AgencyService],
})
export class AgencyModule {}
