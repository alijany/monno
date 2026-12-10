import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { AgencyEntity } from 'src/agency/agency.entity';
import { AgencyPermission } from 'src/agency/agency.permissions';
import { CurrentAgency } from 'src/agency/decorators/current-agency.decorator';
import {
  AgencyScoped,
  RequireAgencyPermission,
} from 'src/agency/decorators/require-agency-permission.decorator';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import {
  formPipes,
  validationPipes,
} from 'src/libs/error/error.pipe.validation';
import { UserEntity } from 'src/user/user.entity';
import {
  AgencyTourOrderDetail,
  AgencyTourOrderListQueryDto,
  AgencyTourOrderListResponse,
  ConfirmTourOrderDto,
  DeclineTourOrderDto,
} from './dtos/tour-order.dto';
import { TourOrderService } from './tour-order.service';

/**
 * The agency's bookings (E10-7). The agency comes from the caller's
 * membership, so another agency's reference reads as not found. Reads follow
 * agency read; confirm and decline need `BOOKING_WRITE` and are refused while
 * the agency is suspended.
 */
@Controller('tour-orders/agency')
@AgencyScoped(AgencyPermission.BOOKING_WRITE)
export class TourOrderAgencyController {
  constructor(private readonly orders: TourOrderService) {}

  @Get()
  @RequireAgencyPermission(AgencyPermission.AGENCY_READ)
  list(
    @CurrentAgency() agency: AgencyEntity,
    @Query(...validationPipes) query: AgencyTourOrderListQueryDto,
  ): Promise<AgencyTourOrderListResponse> {
    return this.orders.listForAgency(agency.id, query);
  }

  @Get(':reference')
  @RequireAgencyPermission(AgencyPermission.AGENCY_READ)
  detail(
    @CurrentAgency() agency: AgencyEntity,
    @Param('reference') reference: string,
  ): Promise<AgencyTourOrderDetail> {
    return this.orders.agencyDetail(agency.id, reference);
  }

  @Post(':reference/confirm')
  confirm(
    @CurrentAgency() agency: AgencyEntity,
    @CurrentUser() user: UserEntity,
    @Param('reference') reference: string,
    @Body(...formPipes) dto: ConfirmTourOrderDto,
  ): Promise<AgencyTourOrderDetail> {
    return this.orders.confirm(agency.id, user, reference, dto);
  }

  @Post(':reference/decline')
  decline(
    @CurrentAgency() agency: AgencyEntity,
    @CurrentUser() user: UserEntity,
    @Param('reference') reference: string,
    @Body(...formPipes) dto: DeclineTourOrderDto,
  ): Promise<AgencyTourOrderDetail> {
    return this.orders.decline(agency.id, user, reference, dto);
  }

  /** A paid immediate booking: confirm at the paid price. */
  @Post(':reference/finalize')
  finalize(
    @CurrentAgency() agency: AgencyEntity,
    @CurrentUser() user: UserEntity,
    @Param('reference') reference: string,
  ): Promise<AgencyTourOrderDetail> {
    return this.orders.finalize(agency.id, user, reference);
  }

  /** A paid immediate booking: decline; the full refund is queued. */
  @Post(':reference/final-decline')
  finalDecline(
    @CurrentAgency() agency: AgencyEntity,
    @CurrentUser() user: UserEntity,
    @Param('reference') reference: string,
    @Body(...formPipes) dto: DeclineTourOrderDto,
  ): Promise<AgencyTourOrderDetail> {
    return this.orders.finalDecline(agency.id, user, reference, dto);
  }
}
