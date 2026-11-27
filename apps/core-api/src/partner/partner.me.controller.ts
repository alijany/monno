import {
  Body,
  Controller,
  Get,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import {
  formPipes,
  validationPipes,
} from 'src/libs/error/error.pipe.validation';
import { UserEntity } from 'src/user/user.entity';
import {
  ApplyPartnerDto,
  PartnerSlugAvailabilityQueryDto,
  toMyPartner,
  UpdatePartnerDto,
} from './dtos/partner.dto';
import { PartnerService } from './partner.service';

/**
 * The applicant's own door (E10-1). Every route resolves the partner from the
 * session user; none takes an id, so there is no row here a caller could name
 * that is not theirs. Registered ahead of the admin controller so `me` and
 * `slug-availability` never fall through to `:id`.
 */
@Controller('partners')
@UseGuards(JwtAuthGuard)
export class PartnerMeController {
  constructor(private readonly partners: PartnerService) {}

  @Get('me')
  async get(@CurrentUser() user: UserEntity) {
    return toMyPartner(await this.partners.findMine(user));
  }

  @Post('me')
  async apply(
    @CurrentUser() user: UserEntity,
    @Body(...formPipes) dto: ApplyPartnerDto,
  ) {
    return toMyPartner(await this.partners.apply(user, dto));
  }

  @Patch('me')
  async update(
    @CurrentUser() user: UserEntity,
    @Body(...formPipes) dto: UpdatePartnerDto,
  ) {
    return toMyPartner(await this.partners.updateMine(user, dto));
  }

  @Get('slug-availability')
  slugAvailability(
    @CurrentUser() user: UserEntity,
    @Query(...validationPipes) query: PartnerSlugAvailabilityQueryDto,
  ) {
    return this.partners.slugAvailability(query.slug, user);
  }
}
