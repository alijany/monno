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
import { TourEntity } from 'src/tour/tour.entity';
import { TourService } from 'src/tour/tour.service';
import { publicVisibilityWhere } from 'src/tour/tour.visibility';
import { UserEntity } from 'src/user/user.entity';
import {
  PartnerOfferState,
  PutPartnerOfferDto,
  toPartnerOfferView,
} from './dtos/partner-offer.dto';
import {
  PARTNER_OFFER_CURRENCY,
  PartnerOfferIneligibility,
  PartnerOfferPolicy,
  PartnerOfferStatus,
  partnerEarnings,
} from './partner-offer.constants';
import { PartnerOfferEntity } from './partner-offer.entity';

const REFUSALS: Record<PartnerOfferIneligibility, string> = {
  tour_not_listed:
    'Only a tour that is listed publicly can be opened to partners.',
  currency_unsupported: 'Only tours priced in toman can be opened to partners.',
  price_unknown: 'A tour needs a known price to be opened to partners.',
};

@Injectable()
export class PartnerOfferService {
  private readonly logger = new Logger(PartnerOfferService.name);

  constructor(
    private readonly em: EntityManager,
    private readonly tours: TourService,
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

    const blocker = await this.ineligibility(tour);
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
  ): Promise<PartnerOfferIneligibility | null> {
    const listed = await this.em.count(TourEntity, {
      id: tour.id,
      ...publicVisibilityWhere(),
    });
    if (!listed) return 'tour_not_listed';
    if (tour.priceCurrency !== PARTNER_OFFER_CURRENCY) {
      return 'currency_unsupported';
    }
    if (tour.priceAmount == null) return 'price_unknown';
    return null;
  }

  private async toState(
    tour: TourEntity,
    offer: PartnerOfferEntity | null,
    previewBasisPoints?: number,
  ): Promise<PartnerOfferState> {
    const reason = await this.ineligibility(tour);
    const basisPoints = previewBasisPoints ?? offer?.commissionBasisPoints;
    const canPreview =
      basisPoints != null &&
      tour.priceAmount != null &&
      tour.priceCurrency === PARTNER_OFFER_CURRENCY;

    return {
      offer: offer ? toPartnerOfferView(offer) : null,
      eligibility: reason ? { eligible: false, reason } : { eligible: true },
      listedToPartners: offer?.status === PartnerOfferStatus.OPEN && !reason,
      preview: canPreview
        ? {
            basisPoints,
            currency: tour.priceCurrency,
            from: partnerEarnings(tour.priceAmount, basisPoints),
            to:
              tour.priceToAmount != null &&
              tour.priceToAmount !== tour.priceAmount
                ? partnerEarnings(tour.priceToAmount, basisPoints)
                : undefined,
          }
        : null,
    };
  }
}
