import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';
import { AgencyModule } from 'src/agency/agency.module';
import { LeadActivityEntity } from './lead-activity.entity';
import {
  LeadReportAdminController,
  LeadReportController,
} from './lead-report.controller';
import { LeadReportService } from './lead-report.service';
import { LeadController } from './lead.controller';
import { LeadDataRemovalService } from './lead.data-removal.service';
import { LeadEntity } from './lead.entity';
import { LeadService } from './lead.service';
import { TravelerRequestController } from './traveler-request.controller';
import {
  TravelerRequestEntity,
  TravelerRequestTransitionEntity,
} from './traveler-request.entity';
import { TravelerRequestPublicController } from './traveler-request.public.controller';
import { TravelerRequestService } from './traveler-request.service';

@Module({
  imports: [
    MikroOrmModule.forFeature([
      LeadEntity,
      LeadActivityEntity,
      TravelerRequestEntity,
      TravelerRequestTransitionEntity,
    ]),
    // `AgencyMemberService` for assignee eligibility, and the guards'
    // `AgencyService`. One-way: AgencyModule does not import this one.
    AgencyModule,
  ],
  controllers: [
    LeadReportController,
    LeadReportAdminController,
    LeadController,
    TravelerRequestController,
    TravelerRequestPublicController,
  ],
  providers: [
    LeadService,
    LeadDataRemovalService,
    TravelerRequestService,
    LeadReportService,
  ],
  // Erasure is an internal operator primitive; traveler-request acceptance
  // builds its lead through `LeadService.buildLead` inside this module.
  exports: [LeadService, LeadDataRemovalService],
})
export class LeadModule {}
