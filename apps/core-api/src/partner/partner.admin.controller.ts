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
  ChangePartnerStatusDto,
  PartnerListQueryDto,
  toPartnerReviewItem,
} from './dtos/partner.dto';
import { PartnerActivityService } from './partner.activity.service';
import { PartnerService } from './partner.service';

/** The review queue (E10-1). Platform staff only. */
@Controller('partners')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class PartnerAdminController {
  constructor(
    private readonly partners: PartnerService,
    private readonly activity: PartnerActivityService,
  ) {}

  @Get()
  list(@Query(...validationPipes) query: PartnerListQueryDto) {
    return this.partners.list(query);
  }

  /**
   * One partner for the admin detail page: the review row, so the decision
   * works on it unchanged, and what the partner has done since approval.
   */
  @Get(':id')
  async get(@Param('id', ParseIntPipe) id: number) {
    const partner = toPartnerReviewItem(await this.partners.getForReview(id));
    return { partner, activity: await this.activity.forPartner(id) };
  }

  /**
   * Approve, reject, suspend or reinstate. Its own route so a decision can
   * never ride along with another edit, and returns the updated row so the
   * queue can replace it in place.
   */
  @Patch(':id/status')
  async changeStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body(...formPipes) dto: ChangePartnerStatusDto,
    @CurrentUser() user: UserEntity,
  ) {
    return {
      partner: toPartnerReviewItem(
        await this.partners.changeStatus(id, dto, user),
      ),
    };
  }
}
