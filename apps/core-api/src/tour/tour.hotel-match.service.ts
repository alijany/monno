import { EntityManager, EntityRepository } from '@mikro-orm/core';
import { InjectRepository } from '@mikro-orm/nestjs/mikro-orm.common';
import { Injectable } from '@nestjs/common';
import { toHotelCity } from 'src/hotel/hotel-admin.service';
import { HotelCatalogService } from 'src/hotel/hotel-catalog.service';
import { HotelStatus } from 'src/hotel/hotel.constants';
import { HotelEntity } from 'src/hotel/hotel.entity';
import { normalizeHotelName } from 'src/hotel/hotel.util.normalize';
import { LocationResolverService } from 'src/locations/locations.resolver.service';
import { normalizeLocationName } from 'src/locations/locations.util.normalize';
import { ListHotelMatchesQueryDto } from './dtos/tour-hotel-match.dto';
import {
  TourHotelMatch,
  TourLocationResolution,
  TourSourceStatus,
  UNMATCHED_HOTEL_REASONS,
} from './tour.constants';
import { TourEntity } from './tour.entity';
import { TourVariantEntity } from './tour-variant.entity';

const DEFAULT_PAGE_SIZE = 50;

/**
 * Words that describe a class of hotel rather than name one: the article
 * "hotel", star ratings and the counting words before them. An option made of
 * nothing else ("هتل ۴ ستاره", "5* hotel") names no property.
 */
const CLASS_WORDS = new Set([
  'هتل',
  'هتلهای',
  'های',
  'hotel',
  'hotels',
  'ستاره',
  'درجه',
  'star',
  'stars',
  '*',
  'یک',
  'دو',
  'سه',
  'چهار',
  'پنج',
  'و',
  'or',
  'and',
]);

/** Phrases that say the property is not decided yet or may be another. */
const UNDECIDED =
  /مشابه|similar|نامشخص|مشخص نشده|اعلام می ?شود|متعاقبا|\btb[ad]\b|to be (?:announced|confirmed)/;

/**
 * Whether option text names no single property, judged on the normalized
 * name so it agrees with what a match would compare.
 */
export function isVagueHotelText(normalized: string): boolean {
  if (UNDECIDED.test(normalized)) return true;
  const words = normalized.replace(/\*/g, ' * ').split(/\s+/).filter(Boolean);
  return words.every((word) => /^\d+$/.test(word) || CLASS_WORDS.has(word));
}

function words(text: string): string[] {
  return normalizeLocationName(text)
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter(Boolean);
}

/**
 * Whether the title names the city as whole words, under any of its alias
 * index names. Whole words, so "وان" (Van) is not found inside "کاروان".
 */
export function titleNamesCity(title: string, cityNames: string[]): boolean {
  const titleWords = words(title);
  return cityNames.some((name) => {
    const nameWords = words(name);
    if (!nameWords.length) return false;
    for (let i = 0; i + nameWords.length <= titleWords.length; i++) {
      if (nameWords.every((word, j) => titleWords[i + j] === word)) return true;
    }
    return false;
  });
}

/** The city the tour's hotels can be looked up in, or why there is none. */
type HotelCity = { cityId: number } | { reason: TourHotelMatch };

/**
 * Links crawled hotel options to the shared catalog
 * (docs/engine/tour-variants-and-pricing.md §Crawl matching), and lists the
 * options it could not link for the operator.
 *
 * A link needs a trusted city and exactly one approved hotel there whose name
 * or reviewed alias equals the option's text once normalized. The city is the
 * tour's destination only when it resolved to one catalog city *and* the title
 * names it: a destination is often the arrival point of a multi-stop trip, so
 * on its own it does not say where the hotel is.
 */
@Injectable()
export class TourHotelMatchService {
  constructor(
    @InjectRepository(TourVariantEntity)
    private readonly variantRepository: EntityRepository<TourVariantEntity>,
    private readonly hotels: HotelCatalogService,
    private readonly locations: LocationResolverService,
  ) {}

  /**
   * Judge the tour's options that have no hotel yet, in place: set the link
   * when one hotel matches, otherwise record why not. Options that already
   * have a hotel are not passed in — a later crawl with weaker evidence must
   * not undo a link.
   */
  async matchOptions(
    tour: TourEntity,
    options: TourVariantEntity[],
    em: EntityManager,
  ): Promise<void> {
    const pending: [TourVariantEntity, string][] = [];
    for (const option of options) {
      const name = normalizeHotelName(option.hotelName);
      if (!name) option.hotelMatch = TourHotelMatch.HOTEL_MISSING;
      else if (isVagueHotelText(name)) {
        option.hotelMatch = TourHotelMatch.HOTEL_VAGUE;
      } else pending.push([option, name]);
    }
    if (!pending.length) return;

    const city = await this.hotelCity(tour, em);
    if ('reason' in city) {
      for (const [option] of pending) option.hotelMatch = city.reason;
      return;
    }

    const candidates = await this.hotels.findExactInCity(
      city.cityId,
      pending.map(([, name]) => name),
      em,
    );
    for (const [option, name] of pending) {
      const found = candidates.get(name) ?? [];
      const approved = found.filter(
        (hotel) => hotel.status === HotelStatus.APPROVED,
      );
      if (approved.length === 1) {
        option.hotel = em.getReference(HotelEntity, approved[0].id);
        option.hotelMatch = TourHotelMatch.MATCHED;
      } else if (approved.length > 1) {
        option.hotelMatch = TourHotelMatch.HOTEL_AMBIGUOUS;
      } else if (found.length) {
        option.hotelMatch = TourHotelMatch.PENDING_ONLY;
      } else {
        option.hotelMatch = TourHotelMatch.NOT_FOUND;
      }
    }
  }

  /**
   * Crawled options the catalog could not link, newest tours first, with the
   * text the source printed so an operator can add the missing spelling.
   */
  async listUnmatched(query: ListHotelMatchesQueryDto) {
    const [variants, total] = await this.variantRepository.findAndCount(
      {
        hotel: null,
        hotelMatch: query.reason ?? { $in: UNMATCHED_HOTEL_REASONS },
        sourceStatus: TourSourceStatus.ACTIVE,
        tour: {
          sourceStatus: { $ne: TourSourceStatus.REMOVED },
          ...(query.agencyId ? { agency: query.agencyId } : {}),
        },
      },
      {
        populate: [
          'tour',
          'tour.agency',
          'tour.destinationCity',
          'tour.destinationCity.country',
          'tour.destinationCity.province',
        ],
        orderBy: { tour: { id: 'DESC' }, sortOrder: 'ASC', id: 'ASC' },
        limit: query.limit ?? DEFAULT_PAGE_SIZE,
        offset: query.offset ?? 0,
      },
    );
    return {
      total,
      items: variants.map((variant) => ({
        variantId: variant.id,
        reason: variant.hotelMatch,
        hotelText: variant.hotelName ?? null,
        roomBasis: variant.roomBasis ?? null,
        sourceSeenAt: variant.sourceSeenAt,
        tour: {
          id: variant.tour.id,
          title: variant.tour.title ?? null,
          destination: variant.tour.destination ?? null,
          destinationResolution: variant.tour.destinationResolution,
          sourceUrl: variant.tour.sourceUrl ?? null,
        },
        agency: { id: variant.tour.agency.id, name: variant.tour.agency.name },
        city: variant.tour.destinationCity
          ? toHotelCity(variant.tour.destinationCity)
          : null,
      })),
    };
  }

  private async hotelCity(
    tour: TourEntity,
    em: EntityManager,
  ): Promise<HotelCity> {
    if (tour.destinationResolution === TourLocationResolution.AMBIGUOUS) {
      return { reason: TourHotelMatch.CITY_AMBIGUOUS };
    }
    if (tour.destinationResolution !== TourLocationResolution.RESOLVED) {
      return { reason: TourHotelMatch.CITY_UNKNOWN };
    }
    // Resolved to a whole country: the hotel could be in any of its cities.
    const cityId = tour.destinationCity?.id;
    if (!cityId || !tour.title) {
      return { reason: TourHotelMatch.CITY_UNCONFIRMED };
    }
    const names = await this.locations.cityNames(cityId, em);
    return titleNamesCity(tour.title, names)
      ? { cityId }
      : { reason: TourHotelMatch.CITY_UNCONFIRMED };
  }
}
