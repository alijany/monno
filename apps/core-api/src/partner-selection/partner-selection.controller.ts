import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { validationPipes } from 'src/libs/error/error.pipe.validation';
import { UserEntity } from 'src/user/user.entity';
import {
  PartnerCatalogQueryDto,
  PartnerCatalogResponse,
  PartnerSelectionResponse,
  ReorderSelectionDto,
} from './dtos/partner-selection.dto';
import { PartnerSelectionService } from './partner-selection.service';

/**
 * An approved partner's catalog and selection (E10-3). Like every
 * `partners/me` route the partner comes from the session user and no route
 * takes a partner id; the service answers 403 `partner.not_approved` to anyone
 * else. These are the only routes that carry commission and earnings to a
 * partner — none of it is public.
 */
@Controller('partners/me')
@UseGuards(JwtAuthGuard)
export class PartnerSelectionController {
  constructor(private readonly selections: PartnerSelectionService) {}

  @Get('offers')
  catalog(
    @CurrentUser() user: UserEntity,
    @Query(...validationPipes) query: PartnerCatalogQueryDto,
  ): Promise<PartnerCatalogResponse> {
    return this.selections.catalog(user, query);
  }

  @Get('selections')
  list(@CurrentUser() user: UserEntity): Promise<PartnerSelectionResponse> {
    return this.selections.selections(user);
  }

  // Declared before `:offerId` so the literal segment is matched first.
  @Put('selections/order')
  reorder(
    @CurrentUser() user: UserEntity,
    @Body(...validationPipes) dto: ReorderSelectionDto,
  ): Promise<PartnerSelectionResponse> {
    return this.selections.reorder(user, dto.offerIds);
  }

  @Put('selections/:offerId')
  select(
    @CurrentUser() user: UserEntity,
    @Param('offerId', ParseIntPipe) offerId: number,
  ): Promise<PartnerSelectionResponse> {
    return this.selections.select(user, offerId);
  }

  @Delete('selections/:offerId')
  unselect(
    @CurrentUser() user: UserEntity,
    @Param('offerId', ParseIntPipe) offerId: number,
  ): Promise<PartnerSelectionResponse> {
    return this.selections.unselect(user, offerId);
  }
}
