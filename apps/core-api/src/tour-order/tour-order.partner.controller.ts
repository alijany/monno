import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { validationPipes } from 'src/libs/error/error.pipe.validation';
import { PartnerService } from 'src/partner/partner.service';
import { UserEntity } from 'src/user/user.entity';
import {
  PartnerTourOrderListResponse,
  TourOrderPageQueryDto,
} from './dtos/tour-order.dto';
import { TourOrderService } from './tour-order.service';

/**
 * The bookings attributed to an approved partner and what each earns (E10-9,
 * docs/engine/partner-sales.md §Partner commission). Like every `partners/me`
 * route the partner comes from the session user, and anyone not approved gets
 * 403 `partner.not_approved`.
 */
@Controller('partners/me')
@UseGuards(JwtAuthGuard)
export class TourOrderPartnerController {
  constructor(
    private readonly partners: PartnerService,
    private readonly orders: TourOrderService,
  ) {}

  @Get('orders')
  async list(
    @CurrentUser() user: UserEntity,
    @Query(...validationPipes) query: TourOrderPageQueryDto,
  ): Promise<PartnerTourOrderListResponse> {
    const partner = await this.partners.requireApproved(user);
    return this.orders.listForPartner(partner.id, query);
  }
}
