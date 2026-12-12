import { EntityRepository } from '@mikro-orm/core';
import { InjectRepository } from '@mikro-orm/nestjs/mikro-orm.common';
import { Injectable } from '@nestjs/common';
import { AgencyChannelEntity } from 'src/agency/agency-channel.entity';
import { AgencyChannelType } from 'src/agency/agency.constants';
import {
  PublicTour,
  PublicTourDeparture,
  PublicTourPlace,
  PublicTourSitemapResponse,
  PublicTourVariant,
  PublicToursQueryDto,
  PublicToursResponse,
} from './dtos/public-tour.dto';
import { TourDepartureEntity } from './tour-departure.entity';
import {
  activeVariants,
  departureSeatsLeft,
  isDepartureSoldOut,
  isTourSoldOut,
  PUBLIC_SEATS_LEFT_MAX,
  soldOutLast,
} from './tour.availability';
import { upcomingDepartures } from './tour.departure';
import { TourEntity } from './tour.entity';
import { tourFreshnessOf } from './tour.freshness';
import { effectivePriceBasis } from './tour.price';
import { TourVariantEntity } from './tour-variant.entity';
import {
  departsWithin,
  publicVisibilityWhere,
  startOfToday,
} from './tour.visibility';
import { CodedNotFoundException } from 'src/libs/error/error.exception.coded';
import { resolveLocale } from 'src/libs/i18n/i18n.constants';
import { PartnerOfferStatus } from 'src/partner-offer/partner-offer.constants';
import { PartnerOfferEntity } from 'src/partner-offer/partner-offer.entity';
import { HeldSeats, heldSeatsOfTours } from 'src/tour-order/tour-order.seats';

const DEFAULT_PAGE_SIZE = 12;

/**
 * Hard ceiling on the sitemap feed. The sitemaps protocol caps one file at
 * 50,000 URLs, so a feed larger than this could not be published anyway — and
 * an unauthenticated endpoint should never answer with an unbounded query.
 * Splitting into multiple sitemaps is the answer if the directory ever reaches
 * it; nothing in the product is near that today.
 */
const SITEMAP_MAX_ROWS = 50_000;

/**
 * Read model behind the public B2C tour listing (E7-1) — the only place tour
 * data leaves the platform unauthenticated.
 *
 * Two responsibilities, both deliberate (docs/engine/e7-public-site.md §2/§4):
 * visibility (who may be listed at all) and projection (which fields a
 * traveler may see). The admin {@link TourService} stays untouched; this is a
 * separate surface precisely so the guarded one can never leak by accident.
 */
@Injectable()
export class TourPublicService {
  constructor(
    @InjectRepository(TourEntity)
    private readonly tourRepository: EntityRepository<TourEntity>,
    @InjectRepository(AgencyChannelEntity)
    private readonly channelRepository: EntityRepository<AgencyChannelEntity>,
  ) {}

  async list(query: PublicToursQueryDto): Promise<PublicToursResponse> {
    const [items, total] = await this.tourRepository.findAndCount(
      // One language at a time. `resolveLocale` here is what makes that
      // unconditional: a caller that names no language gets the default one's
      // tours, never a mixed listing.
      publicTourWhere({ ...query, language: resolveLocale(query.language) }),
      {
        populate: [
          'agency',
          'variants',
          'departures',
          'destinationCity',
          'destinationCountry',
        ],
        orderBy: [
          // Sold-out tours stay visible but sink to the bottom (founder,
          // 2026-08-04).
          soldOutLast(),
          // Soonest departures first; Postgres sorts NULLs last on ASC, which
          // is what we want — unknown-date tours trail the dated ones.
          { departureDate: 'ASC' },
          { updated_at: 'DESC' },
        ],
        limit: query.limit ?? DEFAULT_PAGE_SIZE,
        offset: query.offset ?? 0,
      },
    );

    const [held, instagramByAgency, bookable] = await Promise.all([
      heldSeatsOfTours(this.tourRepository.getEntityManager(), items),
      this.instagramHandles(items),
      this.bookableTourIds(items),
    ]);
    return {
      items: items.map((tour) =>
        toPublicTour(
          tour,
          held,
          instagramByAgency.get(tour.agency.id),
          bookable.has(tour.id),
        ),
      ),
      total,
    };
  }

  /**
   * Detail view. Applies the *same* visibility rules as the list — a departed
   * tour, a removed one, or one whose agency isn't active must 404 publicly
   * rather than stay reachable by id.
   *
   * Deliberately *not* filtered by content language, unlike the list: a link
   * someone shared must keep working. The projection carries the tour's
   * language and the PWA sends the reader to the locale it is written in.
   */
  async getOneOrThrow(id: number): Promise<PublicTour> {
    const tour = await this.tourRepository.findOne(
      { ...publicTourWhere({}), id },
      {
        populate: [
          'agency',
          'variants',
          'departures',
          'destinationCity',
          'destinationCountry',
        ],
      },
    );
    if (!tour) {
      throw new CodedNotFoundException(
        'tour.not_found',
        `Tour ${id} not found`,
        {
          id,
        },
      );
    }
    const [held, instagramByAgency, bookable] = await Promise.all([
      heldSeatsOfTours(this.tourRepository.getEntityManager(), [tour]),
      this.instagramHandles([tour]),
      this.bookableTourIds([tour]),
    ]);
    return toPublicTour(
      tour,
      held,
      instagramByAgency.get(tour.agency.id),
      bookable.has(tour.id),
    );
  }

  /**
   * The sitemap feed: every tour a search engine may currently have a URL for,
   * and nothing else.
   *
   * Same `publicVisibilityWhere()` as the list and the detail view, which is
   * the whole point — a tour's presence in the sitemap and the existence of
   * its page are one decision, so a confirmed-removed or departed tour leaves
   * both on the next request without a second rule to keep in step.
   *
   * Not filtered by content language: each tour has exactly one canonical URL,
   * in the language it was published in, and the caller reads
   * `contentLanguage` to build it.
   */
  async listForSitemap(): Promise<PublicTourSitemapResponse> {
    const tours = await this.tourRepository.find(publicVisibilityWhere(), {
      // A whitelist at the query level too, so a future entity field cannot
      // reach this response by being added to the projection below.
      fields: ['id', 'contentLanguage', 'updated_at'],
      orderBy: { updated_at: 'DESC' },
      limit: SITEMAP_MAX_ROWS,
    });

    return {
      items: tours.map((tour) => ({
        id: tour.id,
        contentLanguage: tour.contentLanguage,
        updatedAt: tour.updated_at.toISOString(),
      })),
    };
  }

  /**
   * Which of these tours can be booked on Monno (E10-7): an `open` partner
   * offer on a tour that already passed the public-listing query these reads
   * start from (docs/engine/partner-sales.md §Bookings). Read by entity, as
   * `TourService.partnerOffersFor` does, so this module keeps no edge to the
   * partner-offer module.
   */
  private async bookableTourIds(tours: TourEntity[]): Promise<Set<number>> {
    if (!tours.length) return new Set();
    const offers = await this.tourRepository
      .getEntityManager()
      .find(PartnerOfferEntity, {
        tour: { $in: tours.map((tour) => tour.id) },
        status: PartnerOfferStatus.OPEN,
      });
    return new Set(offers.map((offer) => offer.tour.id));
  }

  /**
   * Instagram handles for the listed agencies, keyed by agency id. Agencies
   * expose their handle through an `instagram` channel; `AgencyEntity` has no
   * channel collection, so this is a second read rather than a populate.
   */
  private async instagramHandles(
    tours: TourEntity[],
  ): Promise<Map<number, string>> {
    const agencyIds = [...new Set(tours.map((tour) => tour.agency.id))];
    if (!agencyIds.length) return new Map();

    const channels = await this.channelRepository.find({
      agency: { $in: agencyIds },
      type: AgencyChannelType.INSTAGRAM,
    });
    return new Map(
      channels.map((channel) => [channel.agency.id, channel.address]),
    );
  }
}

/**
 * The traveler-facing projection of one tour — a whitelist, so a new entity
 * field never reaches the public surface by accident. Exported so a partner
 * storefront (E10-4) projects the same fields and then removes the agency's
 * direct contacts, rather than keeping a copy that drifts.
 */
export function toPublicTour(
  tour: TourEntity,
  held: HeldSeats,
  instagram?: string,
  bookable = false,
): PublicTour {
  return {
    id: tour.id,
    bookable,
    sourceUrl: tour.sourceUrl ?? undefined,
    title: tour.title,
    contentLanguage: tour.contentLanguage,
    destination: tour.destination,
    origin: tour.origin,
    place: toPublicPlace(tour),
    nights: tour.nights,
    hotelName: tour.hotelName,
    hotelStars: tour.hotelStars,
    flightType: tour.flightType,
    services: tour.services,
    images: tour.images,

    departureDate: tour.departureDate?.toISOString(),
    returnDate: tour.returnDate?.toISOString(),
    departureDateRaw: tour.departureDateRaw,
    returnDateRaw: tour.returnDateRaw,

    priceAmount: tour.priceAmount,
    priceToAmount: tour.priceToAmount,
    priceCurrency: tour.priceCurrency,
    priceAddOnAmount: tour.priceAddOnAmount ?? undefined,
    priceAddOnCurrency: tour.priceAddOnCurrency ?? undefined,
    priceToAddOnAmount: tour.priceToAddOnAmount ?? undefined,
    priceBasis: effectivePriceBasis(tour, tour),

    soldOut: isTourSoldOut(tour, held),
    freshness: tourFreshnessOf(tour),

    variants: activeVariants(tour).map((variant) =>
      toPublicVariant(variant, tour),
    ),
    departures: upcomingDepartures(tour.departures.getItems()).map(
      (departure) => toPublicDeparture(departure, held),
    ),

    agency: {
      name: tour.agency.name,
      phone: tour.agency.phone,
      instagram,
    },
  };
}

/**
 * Visibility (the agency is active, the tour is still in its source and
 * hasn't departed) comes from `tour.visibility.ts`, which also states the
 * same rules as a per-tour predicate for the agency's own "تورهای من" screen.
 * Only the browse filters are built here. Exported so the partner catalog
 * (E10-3) browses with the very same filters rather than a copy of them.
 */
export function publicTourWhere(
  query: PublicToursQueryDto,
): Record<string, unknown> {
  const visibility = publicVisibilityWhere();

  // One range, so a single departure has to satisfy both ends, and never
  // starting before today: a past date of a tour with later ones is no match.
  if (query.departureFrom || query.departureTo) {
    const today = startOfToday();
    const from = query.departureFrom
      ? new Date(query.departureFrom)
      : undefined;
    visibility.$and.push(
      departsWithin({
        $gte: from && from > today ? from : today,
        ...(query.departureTo && { $lte: new Date(query.departureTo) }),
      }),
    );
  }

  const where: Record<string, unknown> = { ...visibility };
  // Crawled text is not translated, so the listing shows one language rather
  // than mixing in tours the visitor cannot read (founder, 2026-08-26;
  // docs/engine/localization.md §"Crawled content"). `list` always resolves a
  // language; the detail view deliberately passes none.
  if (query.language) where.contentLanguage = query.language;
  if (query.destination) {
    where.destination = { $ilike: `%${query.destination}%` };
  }
  if (query.destinationCityId) where.destinationCity = query.destinationCityId;
  if (query.destinationCountryId) {
    where.destinationCountry = query.destinationCountryId;
  }
  return where;
}

/**
 * The resolved destination, or undefined when it never resolved — an
 * unresolved tour falls back to its raw `destination` text in the UI rather
 * than showing a guessed place.
 */
export function toPublicPlace(tour: TourEntity): PublicTourPlace | undefined {
  if (tour.destinationCity) {
    return {
      cityId: tour.destinationCity.id,
      countryId: tour.destinationCountry?.id,
      nameEn: tour.destinationCity.nameEn,
      nameFa: tour.destinationCity.nameFa,
    };
  }
  if (tour.destinationCountry) {
    return {
      countryId: tour.destinationCountry.id,
      nameEn: tour.destinationCountry.nameEn,
      nameFa: tour.destinationCountry.nameFa,
    };
  }
  return undefined;
}

function toPublicDeparture(
  departure: TourDepartureEntity,
  held: HeldSeats,
): PublicTourDeparture {
  const soldOut = isDepartureSoldOut(departure, held);
  const left = departureSeatsLeft(departure, held);
  return {
    id: departure.id,
    departureDate: departure.departureDate?.toISOString(),
    returnDate: departure.returnDate?.toISOString(),
    departureDateRaw: departure.departureDateRaw ?? undefined,
    returnDateRaw: departure.returnDateRaw ?? undefined,
    priceAmount: departure.priceAmount ?? undefined,
    priceCurrency: departure.priceCurrency ?? undefined,
    priceAddOnAmount: departure.priceAddOnAmount ?? undefined,
    priceAddOnCurrency: departure.priceAddOnCurrency ?? undefined,
    soldOut,
    seatsLeft:
      !soldOut && left != null && left <= PUBLIC_SEATS_LEFT_MAX
        ? left
        : undefined,
  };
}

function toPublicVariant(
  variant: TourVariantEntity,
  tour: TourEntity,
): PublicTourVariant {
  return {
    id: variant.id,
    hotelName: variant.hotelName,
    hotelStars: variant.hotelStars,
    roomBasis: variant.roomBasis,
    flightType: variant.flightType,
    priceAmount: variant.priceAmount,
    priceCurrency: variant.priceCurrency,
    priceAddOnAmount: variant.priceAddOnAmount ?? undefined,
    priceAddOnCurrency: variant.priceAddOnCurrency ?? undefined,
    priceBasis: effectivePriceBasis(variant, tour),
    soldOut: variant.soldOut,
  };
}
