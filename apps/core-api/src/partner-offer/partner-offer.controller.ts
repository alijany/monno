import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { CurrentAgency } from 'src/agency/decorators/current-agency.decorator';
import {
  AgencyScoped,
  RequireAgencyPermission,
} from 'src/agency/decorators/require-agency-permission.decorator';
import { AgencyEntity } from 'src/agency/agency.entity';
import { AgencyPermission } from 'src/agency/agency.permissions';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import {
  formPipes,
  validationPipes,
} from 'src/libs/error/error.pipe.validation';
import { UserEntity } from 'src/user/user.entity';
import {
  PartnerOfferPreviewQueryDto,
  PartnerOfferState,
  PutPartnerOfferDto,
  SetOfferInstantCheckoutDto,
} from './dtos/partner-offer.dto';
import { PartnerOfferService } from './partner-offer.service';

/**
 * A tour's partner offer, beside the agency's other own-tour routes (E10-2).
 * The agency comes from membership like every `tours/me` route, so another
 * agency's tour reads as not found. Reading is any member's; opening, changing
 * the rate, choosing how bookings arrive (instant checkout) and closing are the
 * owner's (`PARTNER_OFFER_WRITE`), and refused
 * while suspended because that capability is not suspension-safe.
 */
@Controller('tours/me')
@AgencyScoped(AgencyPermission.PARTNER_OFFER_WRITE)
export class PartnerOfferController {
  constructor(private readonly offers: PartnerOfferService) {}

  @Get(':tourId/partner-offer')
  @RequireAgencyPermission(AgencyPermission.AGENCY_READ)
  get(
    @CurrentAgency() agency: AgencyEntity,
    @Param('tourId', ParseIntPipe) tourId: number,
    @Query(...validationPipes) query: PartnerOfferPreviewQueryDto,
  ): Promise<PartnerOfferState> {
    return this.offers.state(agency, tourId, query.basisPoints);
  }

  @Put(':tourId/partner-offer')
  put(
    @CurrentAgency() agency: AgencyEntity,
    @Param('tourId', ParseIntPipe) tourId: number,
    @Body(...formPipes) dto: PutPartnerOfferDto,
    @CurrentUser() user: UserEntity,
  ): Promise<PartnerOfferState> {
    return this.offers.put(agency, tourId, dto, user);
  }

  /** Whether this tour's bookings are paid at once; null follows the agency. */
  @Put(':tourId/partner-offer/instant-checkout')
  setInstantCheckout(
    @CurrentAgency() agency: AgencyEntity,
    @Param('tourId', ParseIntPipe) tourId: number,
    @Body(...formPipes) dto: SetOfferInstantCheckoutDto,
    @CurrentUser() user: UserEntity,
  ): Promise<PartnerOfferState> {
    return this.offers.setInstantCheckout(agency, tourId, dto, user);
  }

  @Post(':tourId/partner-offer/close')
  close(
    @CurrentAgency() agency: AgencyEntity,
    @Param('tourId', ParseIntPipe) tourId: number,
    @CurrentUser() user: UserEntity,
  ): Promise<PartnerOfferState> {
    return this.offers.close(agency, tourId, user);
  }
}
