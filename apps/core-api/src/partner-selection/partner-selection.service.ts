import {
  EntityManager,
  UniqueConstraintViolationException,
} from '@mikro-orm/core';
import { Injectable } from '@nestjs/common';
import { AgencyStatus } from 'src/agency/agency.constants';
import {
  CodedConflictException,
  CodedNotFoundException,
} from 'src/libs/error/error.exception.coded';
import { PartnerEntity } from 'src/partner/partner.entity';
import { PartnerService } from 'src/partner/partner.service';
import { CONVERTIBLE_CURRENCIES } from 'src/exchange-rate/exchange-rate.constants';
import { RateTable } from 'src/exchange-rate/exchange-rate.convert';
import { ExchangeRateService } from 'src/exchange-rate/exchange-rate.service';
import { PartnerOfferStatus } from 'src/partner-offer/partner-offer.constants';
import { PartnerOfferEntity } from 'src/partner-offer/partner-offer.entity';
import { instantCheckoutReadiness } from 'src/partner-offer/partner-offer.instant';
import {
  listedOfferWhere,
  partnerEarningsRange,
} from 'src/partner-offer/partner-offer.listing';
import { HeldSeats, heldSeatsOfTours } from 'src/tour-order/tour-order.seats';
import { isTourSoldOut } from 'src/tour/tour.availability';
import { TourEntity } from 'src/tour/tour.entity';
import { effectivePriceBasis, hasPriceRange } from 'src/tour/tour.price';
import { publicTourWhere, toPublicPlace } from 'src/tour/tour.public.service';
import { tourListingBlocker } from 'src/tour/tour.visibility';
import { UserEntity } from 'src/user/user.entity';
import {
  PartnerBookingPath,
  PartnerCatalogQueryDto,
  PartnerCatalogResponse,
  PartnerOfferPrice,
  PartnerSelectionResponse,
  PartnerSelectionUnavailableReason,
  PartnerTourSummary,
} from './dtos/partner-selection.dto';
import { PartnerSelectionEntity } from './partner-selection.entity';

const CATALOG_PAGE_SIZE = 12;

const OFFER_POPULATE = [
  'tour',
  'tour.agency',
  'tour.destinationCity',
  'tour.destinationCountry',
  // Read by `tourListingBlocker` and, with the options, by `bookingPath`.
  'tour.departures',
  'tour.variants',
] as const;

/**
 * The approved partner's catalog of open offers and the list they promote
 * (E10-3). Every entry point resolves the partner from the session user and
 * refuses anyone not approved, before reading anything.
 */
@Injectable()
export class PartnerSelectionService {
  constructor(
    private readonly em: EntityManager,
    private readonly partners: PartnerService,
    private readonly exchangeRates: ExchangeRateService,
  ) {}

  async catalog(
    user: UserEntity,
    query: PartnerCatalogQueryDto,
  ): Promise<PartnerCatalogResponse> {
    const partner = await this.partners.requireApproved(user);
    const where = listedOfferWhere(
      publicTourWhere({
        destination: query.destination,
        departureFrom: query.departureFrom,
        departureTo: query.departureTo,
      }),
    );

    const [offers, total] = await this.em.findAndCount(
      PartnerOfferEntity,
      where,
      {
        populate: OFFER_POPULATE,
        // Soonest departures first; Postgres sorts unknown dates last on ASC.
        orderBy: [{ tour: { departureDate: 'ASC' } }, { id: 'ASC' }],
        limit: query.limit ?? CATALOG_PAGE_SIZE,
        offset: query.offset ?? 0,
      },
    );

    const selected = offers.length
      ? new Set(
          (
            await this.em.find(
              PartnerSelectionEntity,
              {
                partner: partner.id,
                offer: { $in: offers.map((offer) => offer.id) },
              },
              { fields: ['offer'] },
            )
          ).map((row) => row.offer.id),
        )
      : new Set<number>();

    const [rates, held] = await Promise.all([
      this.exchangeRates.currentRates(),
      heldSeatsOfTours(
        this.em,
        offers.map((offer) => offer.tour),
      ),
    ]);
    return {
      items: offers.map((offer) => ({
        offerId: offer.id,
        tour: toTourSummary(offer.tour),
        agencyName: offer.tour.agency.name,
        price: toPrice(offer.tour),
        soldOut: isTourSoldOut(offer.tour, held),
        services: offer.tour.services,
        cancellationPolicy: offer.cancellationPolicy,
        commissionBasisPoints: offer.commissionBasisPoints,
        // Null only while a foreign price's rate is not current.
        earnings: partnerEarningsRange(
          offer.tour,
          offer.commissionBasisPoints,
          rates,
        ),
        bookingPath: bookingPath(offer, rates, held),
        selected: selected.has(offer.id),
      })),
      total,
    };
  }

  async selections(user: UserEntity): Promise<PartnerSelectionResponse> {
    const partner = await this.partners.requireApproved(user);
    return this.selectionOf(partner.id);
  }

  /**
   * Appends the offer. Idempotent: an offer already selected keeps its row and
   * position, even if it has since stopped being listed — only adding a row
   * requires the offer to be listed now.
   */
  async select(
    user: UserEntity,
    offerId: number,
  ): Promise<PartnerSelectionResponse> {
    const partner = await this.partners.requireApproved(user);
    const existing = await this.em.count(PartnerSelectionEntity, {
      partner: partner.id,
      offer: offerId,
    });

    if (!existing) {
      const listed = await this.em.count(PartnerOfferEntity, {
        $and: [listedOfferWhere(), { id: offerId }],
      });
      if (!listed) {
        throw new CodedNotFoundException(
          'partner.offer_not_listed',
          'This offer is not open to partners.',
          { offerId },
        );
      }

      const last = await this.em.findOne(
        PartnerSelectionEntity,
        { partner: partner.id },
        { orderBy: { position: 'DESC' }, fields: ['position'] },
      );
      const row = this.em.create(PartnerSelectionEntity, {
        partner: this.em.getReference(PartnerEntity, partner.id),
        offer: this.em.getReference(PartnerOfferEntity, offerId),
        position: (last?.position ?? -1) + 1,
        selectedAt: new Date(),
      });

      try {
        await this.em.persistAndFlush(row);
      } catch (error) {
        // The same select racing itself: the unique pair already holds the
        // row, which is exactly what an idempotent select promises.
        if (!(error instanceof UniqueConstraintViolationException)) throw error;
        this.em.clear();
      }
    }

    return this.selectionOf(partner.id);
  }

  /** Idempotent: removing an offer that is not selected changes nothing. */
  async unselect(
    user: UserEntity,
    offerId: number,
  ): Promise<PartnerSelectionResponse> {
    const partner = await this.partners.requireApproved(user);
    await this.em.nativeDelete(PartnerSelectionEntity, {
      partner: partner.id,
      offer: offerId,
    });
    return this.selectionOf(partner.id);
  }

  /**
   * Takes the whole order, never a move: a list that is not exactly the
   * current selection — one missing, extra or repeated — means the client is
   * looking at a stale selection, and guessing its intent would reorder the
   * wrong list.
   */
  async reorder(
    user: UserEntity,
    offerIds: number[],
  ): Promise<PartnerSelectionResponse> {
    const partner = await this.partners.requireApproved(user);
    const rows = await this.em.find(PartnerSelectionEntity, {
      partner: partner.id,
    });
    const byOffer = new Map(rows.map((row) => [row.offer.id, row]));

    if (
      offerIds.length !== rows.length ||
      new Set(offerIds).size !== offerIds.length ||
      offerIds.some((id) => !byOffer.has(id))
    ) {
      throw new CodedConflictException(
        'partner.selection_mismatch',
        'The order must list exactly the offers currently selected.',
      );
    }

    offerIds.forEach((id, index) => {
      byOffer.get(id)!.position = index;
    });
    await this.em.flush();

    return this.selectionOf(partner.id);
  }

  private async selectionOf(
    partnerId: number,
  ): Promise<PartnerSelectionResponse> {
    const rows = await this.em.find(
      PartnerSelectionEntity,
      { partner: partnerId },
      {
        populate: OFFER_POPULATE.map((path) => `offer.${path}` as const),
        orderBy: [{ position: 'ASC' }, { id: 'ASC' }],
      },
    );
    if (!rows.length) return { items: [] };

    // Availability is the catalog's own query, so a row is available exactly
    // when the partner could find it in the catalog; the predicate below only
    // explains a refusal.
    const listed = new Set(
      (
        await this.em.find(
          PartnerOfferEntity,
          {
            $and: [
              listedOfferWhere(),
              { id: { $in: rows.map((row) => row.offer.id) } },
            ],
          },
          { fields: ['id'] },
        )
      ).map((offer) => offer.id),
    );

    const [rates, held] = await Promise.all([
      this.exchangeRates.currentRates(),
      heldSeatsOfTours(
        this.em,
        rows.map((row) => row.offer.tour),
      ),
    ]);
    return {
      items: rows.map((row) => {
        const { offer } = row;
        const available = listed.has(offer.id);
        return {
          offerId: offer.id,
          position: row.position,
          selectedAt: row.selectedAt.toISOString(),
          available,
          reason: available ? undefined : unavailableReason(offer),
          tour: toTourSummary(offer.tour),
          agencyName: offer.tour.agency.name,
          price: toPrice(offer.tour),
          commissionBasisPoints: offer.commissionBasisPoints,
          earnings: partnerEarningsRange(
            offer.tour,
            offer.commissionBasisPoints,
            rates,
          ),
          bookingPath: bookingPath(offer, rates, held),
        };
      }),
    };
  }
}

/**
 * The predicate form of {@link listedOfferWhere}, in the order a partner
 * needs the answer: the agency's decision first, then the listing's reason.
 */
function unavailableReason(
  offer: PartnerOfferEntity,
): PartnerSelectionUnavailableReason {
  const { tour } = offer;
  if (offer.status === PartnerOfferStatus.CLOSED) return 'closed';
  const blocker = tourListingBlocker(tour);
  if (blocker) return blocker;
  if (tour.agency.status !== AgencyStatus.ACTIVE) return 'agency_inactive';
  if (!CONVERTIBLE_CURRENCIES.includes(tour.priceCurrency)) {
    return 'currency_unsupported';
  }
  if (tour.priceAmount == null) return 'price_unknown';
  return 'not_listed';
}

/** The partner's read-only view of {@link instantCheckoutReadiness}. */
function bookingPath(
  offer: PartnerOfferEntity,
  rates: RateTable,
  held: HeldSeats,
): PartnerBookingPath {
  const { payable, choices } = instantCheckoutReadiness(
    offer.tour,
    offer,
    rates,
    held,
  );
  if (!payable) return 'quote';
  return payable === choices ? 'pay_now' : 'mixed';
}

function toTourSummary(tour: TourEntity): PartnerTourSummary {
  return {
    id: tour.id,
    title: tour.title,
    destination: tour.destination,
    place: toPublicPlace(tour),
    origin: tour.origin,
    departureDate: tour.departureDate?.toISOString(),
    returnDate: tour.returnDate?.toISOString(),
    departureDateRaw: tour.departureDateRaw,
    returnDateRaw: tour.returnDateRaw,
    nights: tour.nights,
    image: tour.images?.[0],
  };
}

function toPrice(tour: TourEntity): PartnerOfferPrice {
  const range = hasPriceRange(tour);
  return {
    from: tour.priceAmount,
    to: range ? tour.priceToAmount : undefined,
    currency: tour.priceCurrency,
    addOn: tour.priceAddOnAmount ?? undefined,
    addOnTo: range ? tour.priceToAddOnAmount ?? undefined : undefined,
    addOnCurrency: tour.priceAddOnCurrency ?? undefined,
    basis: effectivePriceBasis(tour, tour),
  };
}
