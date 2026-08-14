import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';
import { AgencyInquiryAdminController } from './agency-inquiry.admin.controller';
import { AgencyInquiryEntity } from './agency-inquiry.entity';
import { AgencyInquiryPublicController } from './agency-inquiry.public.controller';
import { AgencyInquiryService } from './agency-inquiry.service';

@Module({
  imports: [MikroOrmModule.forFeature([AgencyInquiryEntity])],
  controllers: [AgencyInquiryPublicController, AgencyInquiryAdminController],
  providers: [AgencyInquiryService],
})
export class AgencyInquiryModule {}
