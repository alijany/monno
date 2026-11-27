import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';
import { PartnerAdminController } from './partner.admin.controller';
import { PartnerEntity } from './partner.entity';
import { PartnerMeController } from './partner.me.controller';
import { PartnerService } from './partner.service';

@Module({
  imports: [MikroOrmModule.forFeature([PartnerEntity])],
  // The applicant controller first: its literal `me` and `slug-availability`
  // segments must be matched before the admin controller's `:id`.
  controllers: [PartnerMeController, PartnerAdminController],
  providers: [PartnerService],
  exports: [PartnerService],
})
export class PartnerModule {}
