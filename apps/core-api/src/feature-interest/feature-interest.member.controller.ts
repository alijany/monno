import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { AgencyEntity } from 'src/agency/agency.entity';
import { AgencyPermission } from 'src/agency/agency.permissions';
import { CurrentAgency } from 'src/agency/decorators/current-agency.decorator';
import {
  AgencyScoped,
  RequireAgencyPermission,
} from 'src/agency/decorators/require-agency-permission.decorator';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import { formPipes } from 'src/libs/error/error.pipe.validation';
import { UserEntity } from 'src/user/user.entity';
import {
  MemberFeatureInterestResponse,
  UpsertFeatureInterestDto,
} from './dtos/feature-interest.dto';
import {
  assertFeatureKey,
  FeatureInterestService,
} from './feature-interest.service';

/**
 * The agency's own future-feature requests. Agency and actor come from the
 * authenticated request; the path names only the fixed feature key, so there is
 * no record id another agency could guess. Nothing here connects Instagram,
 * grants a permission or contacts anyone.
 */
@Controller('feature-interests')
@AgencyScoped(AgencyPermission.FEATURE_INTEREST_WRITE)
export class FeatureInterestMemberController {
  constructor(private readonly interests: FeatureInterestService) {}

  @Get()
  @RequireAgencyPermission(AgencyPermission.AGENCY_READ)
  list(
    @CurrentAgency() agency: AgencyEntity,
  ): Promise<MemberFeatureInterestResponse> {
    return this.interests.listOwn(agency.id);
  }

  /** Request, update, withdraw or renew — one idempotent answer per feature. */
  @Put(':feature')
  async upsert(
    @CurrentAgency() agency: AgencyEntity,
    @CurrentUser() user: UserEntity,
    @Param('feature') feature: string,
    @Body(...formPipes) dto: UpsertFeatureInterestDto,
  ): Promise<MemberFeatureInterestResponse> {
    await this.interests.upsertOwn(
      agency.id,
      user,
      assertFeatureKey(feature),
      dto,
    );
    return this.interests.listOwn(agency.id);
  }
}
