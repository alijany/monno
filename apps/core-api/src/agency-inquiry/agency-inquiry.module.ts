import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';
import { AgencyModule } from 'src/agency/agency.module';
import { AgencyInquiryAdminController } from './agency-inquiry.admin.controller';
import { AgencyInquiryEntity } from './agency-inquiry.entity';
import { AgencyInquiryMemberController } from './agency-inquiry.member.controller';
import { AgencyInquiryPublicController } from './agency-inquiry.public.controller';
import { AgencyInquiryService } from './agency-inquiry.service';

@Module({
  imports: [
    MikroOrmModule.forFeature([AgencyInquiryEntity]),
    // For `AgencyService`, which `AgencyContextGuard` injects to resolve the
    // member controller's caller. AgencyModule does not import this one, so
    // the edge is one-way.
    AgencyModule,
  ],
  // The member controller before the admin one, matching the ordering rule the
  // agency module states: everything with a literal segment ahead of the
  // controller that owns `:id` on the same path.
  controllers: [
    AgencyInquiryPublicController,
    AgencyInquiryMemberController,
    AgencyInquiryAdminController,
  ],
  providers: [AgencyInquiryService],
})
export class AgencyInquiryModule {}
