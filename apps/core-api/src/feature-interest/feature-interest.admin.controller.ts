import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { RolesGuard } from 'src/auth/guards/roles.guard';
import {
  formPipes,
  validationPipes,
} from 'src/libs/error/error.pipe.validation';
import { Role } from 'src/roles/roles.constants';
import { UserEntity } from 'src/user/user.entity';
import {
  AdminFeatureInterestItem,
  AdminFeatureInterestListResponse,
  FeatureInterestListQueryDto,
  FeatureInterestSummary,
  UpdateFeatureInterestFollowUpDto,
} from './dtos/feature-interest.dto';
import { FeatureInterestService } from './feature-interest.service';

/**
 * Platform follow-up on agencies' feature requests, and the current evidence
 * snapshot. Admin-only; a separate path from the member controller so an
 * agency route can never reach another agency's text or the internal note.
 *
 * The snapshot informs the founder's decision. Nothing here changes product
 * availability.
 */
@Controller('admin/feature-interests')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class FeatureInterestAdminController {
  constructor(private readonly interests: FeatureInterestService) {}

  @Get()
  list(
    @Query(...validationPipes) query: FeatureInterestListQueryDto,
  ): Promise<AdminFeatureInterestListResponse> {
    return this.interests.list(query);
  }

  /** Declared before `:id` so the literal segment wins. */
  @Get('summary')
  summary(): Promise<FeatureInterestSummary> {
    return this.interests.summary();
  }

  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body(...formPipes) dto: UpdateFeatureInterestFollowUpDto,
    @CurrentUser() user: UserEntity,
  ): Promise<AdminFeatureInterestItem> {
    return this.interests.updateFollowUp(id, dto, user);
  }
}
