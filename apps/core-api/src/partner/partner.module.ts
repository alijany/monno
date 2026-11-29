import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';
import { PartnerAdminController } from './partner.admin.controller';
import { PartnerAttributionController } from './partner-attribution.controller';
import { PartnerAttributionEntity } from './partner-attribution.entity';
import { PartnerAttributionService } from './partner-attribution.service';
import { PartnerEntity } from './partner.entity';
import { PartnerMeController } from './partner.me.controller';
import { PartnerService } from './partner.service';

@Module({
  imports: [
    MikroOrmModule.forFeature([PartnerEntity, PartnerAttributionEntity]),
  ],
  // The applicant controller first: its literal `me` and `slug-availability`
  // segments must be matched before the admin controller's `:id`.
  controllers: [
    PartnerMeController,
    PartnerAdminController,
    PartnerAttributionController,
  ],
  providers: [PartnerService, PartnerAttributionService],
  // `PartnerAttributionService` is the contract checkout consumes
  // (`resolveForOrder`) and the storefront signs its action with.
  exports: [PartnerService, PartnerAttributionService],
})
export class PartnerModule {}
