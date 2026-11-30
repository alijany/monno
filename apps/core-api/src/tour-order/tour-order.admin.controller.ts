import {
  Body,
  Controller,
  Get,
  Param,
  Post,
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
  RecordTourOrderPayoutDto,
  RecordTourOrderRefundDto,
  TourOrderPayoutListQueryDto,
  TourOrderPayoutListResponse,
  TourOrderPayoutQueueItem,
  TourOrderRefundListQueryDto,
  TourOrderRefundListResponse,
  TourOrderRefundQueueItem,
} from './dtos/tour-order.dto';
import { TourOrderService } from './tour-order.service';

/**
 * Platform staff record manual booking transfers made outside Veravoy.
 */
@Controller('tour-orders/admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class TourOrderAdminController {
  constructor(private readonly orders: TourOrderService) {}

  @Get('refunds')
  refunds(
    @Query(...validationPipes) query: TourOrderRefundListQueryDto,
  ): Promise<TourOrderRefundListResponse> {
    return this.orders.listRefunds(query);
  }

  @Post(':reference/refund')
  recordRefund(
    @CurrentUser() user: UserEntity,
    @Param('reference') reference: string,
    @Body(...formPipes) dto: RecordTourOrderRefundDto,
  ): Promise<TourOrderRefundQueueItem> {
    return this.orders.recordRefund(user, reference, dto);
  }

  @Get('payouts')
  payouts(
    @Query(...validationPipes) query: TourOrderPayoutListQueryDto,
  ): Promise<TourOrderPayoutListResponse> {
    return this.orders.listPayouts(query);
  }

  @Post(':reference/payout')
  recordPayout(
    @CurrentUser() user: UserEntity,
    @Param('reference') reference: string,
    @Body(...formPipes) dto: RecordTourOrderPayoutDto,
  ): Promise<TourOrderPayoutQueueItem> {
    return this.orders.recordPayout(user, reference, dto);
  }
}
