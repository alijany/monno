import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';
import { AgencyModule } from 'src/agency/agency.module';
import { FeatureInterestAdminController } from './feature-interest.admin.controller';
import { FeatureInterestDataRemovalService } from './feature-interest.data-removal.service';
import { AgencyFeatureInterestEntity } from './feature-interest.entity';
import { FeatureInterestMemberController } from './feature-interest.member.controller';
import { FeatureInterestService } from './feature-interest.service';

@Module({
  imports: [
    MikroOrmModule.forFeature([AgencyFeatureInterestEntity]),
    // The agency guards' `AgencyService`. One-way: AgencyModule does not
    // import this one.
    AgencyModule,
  ],
  controllers: [
    FeatureInterestMemberController,
    FeatureInterestAdminController,
  ],
  providers: [FeatureInterestService, FeatureInterestDataRemovalService],
  // Erasure is an internal operator primitive.
  exports: [FeatureInterestDataRemovalService],
})
export class FeatureInterestModule {}
