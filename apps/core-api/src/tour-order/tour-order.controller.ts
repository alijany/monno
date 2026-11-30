import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import {
  formPipes,
  validationPipes,
} from 'src/libs/error/error.pipe.validation';
import { readPartnerAttributionCookie } from 'src/partner/partner-attribution.token';
import { UserEntity } from 'src/user/user.entity';
import {
  CreateTourOrderDto,
  TourOrderListQueryDto,
  TourOrderPreview,
  TourOrderPreviewQueryDto,
  TravelerTourOrder,
  TravelerTourOrderListResponse,
} from './dtos/tour-order.dto';
import { TourOrderService } from './tour-order.service';

/**
 * A signed-in traveler's bookings (E10-7). Every `me` route resolves orders
 * from the session user, so another traveler's reference reads as not found.
 * Any signed-in account may book; no role is involved.
 */
@Controller('tour-orders')
@UseGuards(JwtAuthGuard)
export class TourOrderController {
  constructor(private readonly orders: TourOrderService) {}

  /** What the booking form shows before submit: path, total and seats. */
  @Get('preview')
  preview(
    @Query(...validationPipes) query: TourOrderPreviewQueryDto,
  ): Promise<TourOrderPreview> {
    return this.orders.preview(query);
  }

  /**
   * The partner attribution cookie is read here and resolved once by the
   * service; nothing in the body can name a partner.
   */
  @Post()
  create(
    @CurrentUser() user: UserEntity,
    @Body(...formPipes) dto: CreateTourOrderDto,
    @Req() req: Request,
  ): Promise<TravelerTourOrder> {
    return this.orders.create(user, dto, readPartnerAttributionCookie(req));
  }

  @Get('me')
  list(
    @CurrentUser() user: UserEntity,
    @Query(...validationPipes) query: TourOrderListQueryDto,
  ): Promise<TravelerTourOrderListResponse> {
    return this.orders.listMine(user.id, query);
  }

  @Get('me/:reference')
  detail(
    @CurrentUser() user: UserEntity,
    @Param('reference') reference: string,
  ): Promise<TravelerTourOrder> {
    return this.orders.travelerDetail(user.id, reference);
  }

  @Post('me/:reference/cancel')
  cancel(
    @CurrentUser() user: UserEntity,
    @Param('reference') reference: string,
  ): Promise<TravelerTourOrder> {
    return this.orders.cancel(user, reference);
  }
}
