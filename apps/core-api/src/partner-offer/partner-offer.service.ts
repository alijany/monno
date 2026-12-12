import {
  EntityManager,
  UniqueConstraintViolationException,
} from '@mikro-orm/core';
import { Injectable, Logger } from '@nestjs/common';
import { AgencyEntity } from 'src/agency/agency.entity';
import {
  CodedBadRequestException,
  CodedConflictException,
  CodedNotFoundException,
} from 'src/libs/error/error.exception.coded';
import { RateTable, toToman } from 'src/exchange-rate/exchange-rate.convert';
import { ExchangeRateService } from 'src/exchange-rate/exchange-rate.service';
import { heldSeatsOfTours } from 'src/tour-order/tour-order.seats';
import { TourEntity } from 'src/tour/tour.entity';
import { tourPriceParts } from 'src/tour/tour.price';
import { TourService } from 'src/tour/tour.service';
import { publicVisibilityWhere } from 'src/tour/tour.visibility';
import { UserEntity } from 'src/user/user.entity';
import {
  PartnerOfferState,
  PutPartnerOfferDto,
  SetOfferInstantCheckoutDto,
  toPartnerOfferView,
} from './dtos/partner-offer.dto';
import {
  PartnerOfferIneligibility,
  PartnerOfferPolicy,
  PartnerOfferStatus,
} from './partner-offer.constants';
import { PartnerOfferEntity } from './partner-offer.entity';
import { instantCheckoutReadiness } from './partner-offer.instant';
import { partnerEarningsRange } from './partner-offer.listing';

const REFUSALS: Record<PartnerOfferIneligibility, string> = {
  tour_not_listed:
    'Only a tour that is listed publicly can be opened to partners.',
  currency_unsupported:
    'Only tours priced in toman, or in a currency with a current exchange rate, can be opened to partners.',
  price_unknown: 'A tour needs a known price to be opened to partners.',
};

@Injectable()
export class PartnerOfferService {
  private readonly logger = new Logger(PartnerOfferService.name);

  constructor(
    private readonly em: EntityManager,
    private readonly tours: TourService,
    private readonly exchangeRates: ExchangeRateService,
  ) {}

  async state(
    agency: AgencyEntity,
    tourId: number,
    previewBasisPoints?: number,
  ): Promise<PartnerOfferState> {
    const tour = await this.tours.getOwnOrThrow(agency.id, tourId);
    const offer = await this.findForTour(tour.id);
    return this.toState(tour, offer, previewBasisPoints);
  }

  async put(
    agency: AgencyEntity,
    tourId: number,
    dto: PutPartnerOfferDto,
    actor: UserEntity,
  ): Promise<PartnerOfferState> {
    const tour = await this.tours.getOwnOrThrow(agency.id, tourId);

    const blocker = await this.ineligibility(
      tour,
      await this.exchangeRates.currentRates(),
    );
    if (blocker) {
      throw new CodedBadRequestException(
        `partner_offer.${blocker}`,
        REFUSALS[blocker],
      );
    }

    const now = new Date();
    const user = this.em.getReference(UserEntity, actor.id);
    let offer = await this.findForTour(tour.id);
    const opening = !offer || offer.status === PartnerOfferStatus.CLOSED;

    if (opening && dto.acceptPolicy !== true) {
      throw new CodedBadRequestException(
        'partner_offer.policy_not_accepted',
        'Accept the cancellation policy to open this tour to partners.',
      );
    }

    if (!offer) {
      offer = this.em.create(PartnerOfferEntity, {
        tour,
        agency: this.em.getReference(AgencyEntity, agency.id),
        status: PartnerOfferStatus.OPEN,
        commissionBasisPoints: dto.commissionBasisPoints,
        rateChangedAt: now,
        cancellationPolicy: PartnerOfferPolicy.STANDARD_PACKAGE_V1,
        policyAcceptedAt: now,
        policyAcceptedBy: user,
        openedAt: now,
        openedBy: user,
      });
    } else if (opening) {
      offer.status = PartnerOfferStatus.OPEN;
      offer.commissionBasisPoints = dto.commissionBasisPoints;
      offer.rateChangedAt = now;
      offer.cancellationPolicy = PartnerOfferPolicy.STANDARD_PACKAGE_V1;
      offer.policyAcceptedAt = now;
      offer.policyAcceptedBy = user;
      offer.openedAt = now;
      offer.openedBy = user;
      offer.closedAt = undefined;
      offer.closedBy = undefined;
    } else if (offer.commissionBasisPoints !== dto.commissionBasisPoints) {
      offer.commissionBasisPoints = dto.commissionBasisPoints;
      offer.rateChangedAt = now;
    }

    try {
      await this.em.persistAndFlush(offer);
    } catch (error) {
      // Two first openings racing for the same tour: the unique tour column is
      // the guarantee, and the loser is told to look again.
      if (error instanceof UniqueConstraintViolationException) {
        throw new CodedConflictException(
          'partner_offer.concurrent_change',
          'This offer was changed at the same time. Reload and try again.',
        );
      }
      throw error;
    }

    this.logger.log(
      `Partner offer for tour ${tour.id} ${opening ? 'opened' : 'updated'} at ${
        offer.commissionBasisPoints
      }bp by user ${actor.id}`,
    );

    return this.toState(tour, offer);
  }

  /** Idempotent: closing a closed offer returns it unchanged. */
  async close(
    agency: AgencyEntity,
    tourId: number,
    actor: UserEntity,
  ): Promise<PartnerOfferState> {
    const tour = await this.tours.getOwnOrThrow(agency.id, tourId);
    const offer = await this.findForTour(tour.id);
    if (!offer) {
      throw new CodedNotFoundException(
        'partner_offer.not_found',
        'This tour has not been opened to partners.',
      );
    }

    if (offer.status === PartnerOfferStatus.OPEN) {
      offer.status = PartnerOfferStatus.CLOSED;
      offer.closedAt = new Date();
      offer.closedBy = this.em.getReference(UserEntity, actor.id);
      await this.em.flush();
      this.logger.log(
        `Partner offer for tour ${tour.id} closed by user ${actor.id}`,
      );
    }

    return this.toState(tour, offer);
  }

  /**
   * The tour's own instant-checkout choice. Lives on the offer row, which is
   * the tour's partner-sales state, so there must be one: opened at least
   * once, open or closed.
   */
  async setInstantCheckout(
    agency: AgencyEntity,
    tourId: number,
    dto: SetOfferInstantCheckoutDto,
    actor: UserEntity,
  ): Promise<PartnerOfferState> {
    const tour = await this.tours.getOwnOrThrow(agency.id, tourId);
    const offer = await this.findForTour(tour.id);
    if (!offer) {
      throw new CodedNotFoundException(
        'partner_offer.not_found',
        'This tour has not been opened to partners.',
      );
    }

    if (offer.instantCheckout !== dto.instantCheckout) {
      offer.instantCheckout = dto.instantCheckout;
      await this.em.flush();
      this.logger.log(
        `Instant checkout for tour ${tour.id} set to ${String(
          dto.instantCheckout ?? 'agency default',
        )} by user ${actor.id}`,
      );
    }

    return this.toState(tour, offer);
  }

  private findForTour(tourId: number) {
    return this.em.findOne(PartnerOfferEntity, { tour: tourId });
  }

  /**
   * The listing half asks the public-listing **query** itself rather than
   * re-deriving it, so partners can never be shown a tour travelers cannot
   * (`tour.visibility.ts`); that query already requires an active agency.
   */
  private async ineligibility(
    tour: TourEntity,
    rates: RateTable,
  ): Promise<PartnerOfferIneligibility | null> {
    const listed = await this.em.count(TourEntity, {
      id: tour.id,
      ...publicVisibilityWhere(),
    });
    if (!listed) return 'tour_not_listed';
    if (tour.priceAmount == null) return 'price_unknown';
    // A foreign or mixed-currency price is sold in toman at the current rate
    // (docs/engine/tour-variants-and-pricing.md §Mixed-currency prices).
    if (!toToman(tourPriceParts(tour), rates)) return 'currency_unsupported';
    return null;
  }

  private async toState(
    tour: TourEntity,
    offer: PartnerOfferEntity | null,
    previewBasisPoints?: number,
  ): Promise<PartnerOfferState> {
    const rates = await this.exchangeRates.currentRates();
    const reason = await this.ineligibility(tour, rates);
    const basisPoints = previewBasisPoints ?? offer?.commissionBasisPoints;

    return {
      offer: offer ? toPartnerOfferView(offer) : null,
      eligibility: reason ? { eligible: false, reason } : { eligible: true },
      listedToPartners: offer?.status === PartnerOfferStatus.OPEN && !reason,
      preview:
        basisPoints != null
          ? partnerEarningsRange(tour, basisPoints, rates)
          : null,
      instantCheckout: {
        agencyDefault: tour.agency.instantCheckout,
        ...instantCheckoutReadiness(
          tour,
          offer,
          rates,
          await heldSeatsOfTours(this.em, [tour]),
        ),
      },
    };
  }
}
