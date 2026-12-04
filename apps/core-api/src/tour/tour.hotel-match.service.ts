import { EntityManager, EntityRepository } from '@mikro-orm/core';
import { InjectRepository } from '@mikro-orm/nestjs/mikro-orm.common';
import { SqlEntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { contains, toHotelCity } from 'src/hotel/hotel-admin.service';
import { HotelCatalogService } from 'src/hotel/hotel-catalog.service';
import { HotelStatus } from 'src/hotel/hotel.constants';
import { HotelEntity } from 'src/hotel/hotel.entity';
import { normalizeHotelName } from 'src/hotel/hotel.util.normalize';
import { LocationResolverService } from 'src/locations/locations.resolver.service';
import { normalizeLocationName } from 'src/locations/locations.util.normalize';
import { CodedConflictException } from 'src/libs/error/error.exception.coded';
import {
  ConfirmCrawledHotelDto,
  ListHotelMatchGroupsQueryDto,
  ListHotelMatchesQueryDto,
} from './dtos/tour-hotel-match.dto';
import {
  TourHotelMatch,
  TourLocationResolution,
  TourSourceStatus,
  UNMATCHED_HOTEL_REASONS,
} from './tour.constants';
import { TourEntity } from './tour.entity';
import { TourVariantEntity } from './tour-variant.entity';

const DEFAULT_PAGE_SIZE = 50;
const SUGGESTION_LIMIT = 8;
const REVIEWABLE_REASONS = [
  TourHotelMatch.NOT_FOUND,
  TourHotelMatch.HOTEL_AMBIGUOUS,
  TourHotelMatch.PENDING_ONLY,
];
const REVIEW_RELATIONS = [
  'tour',
  'tour.agency',
  'tour.destinationCity',
  'tour.destinationCity.country',
  'tour.destinationCity.province',
] as const;

/** Strip a complete trailing city name to look for suggestions only. */
export function withoutCitySuffix(name: string, cityNames: string[]) {
  const suffix = cityNames
    .map(normalizeHotelName)
    .filter((city) => city && name.endsWith(` ${city}`))
    .sort((a, b) => b.length - a.length)[0];
  return suffix ? name.slice(0, -suffix.length).trim() : name;
}

interface MatchGroupRow {
  variant_id: number;
  occurrences: number;
  total: number;
  option_count: number;
}

function optionView(variant: TourVariantEntity) {
  const { tour } = variant;
  return {
    variantId: variant.id,
    reason: variant.hotelMatch,
    hotelText: variant.hotelName ?? null,
    roomBasis: variant.roomBasis ?? null,
    sourceSeenAt: variant.sourceSeenAt,
    tour: {
      id: tour.id,
      title: tour.title ?? null,
      destination: tour.destination ?? null,
      destinationResolution: tour.destinationResolution,
      sourceUrl: tour.sourceUrl ?? null,
    },
    agency: { id: tour.agency.id, name: tour.agency.name },
    city: tour.destinationCity ? toHotelCity(tour.destinationCity) : null,
  };
}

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
        populate: REVIEW_RELATIONS,
        orderBy: { tour: { id: 'DESC' }, sortOrder: 'ASC', id: 'ASC' },
        limit: query.limit ?? DEFAULT_PAGE_SIZE,
        offset: query.offset ?? 0,
      },
    );
    return {
      total,
      items: variants.map(optionView),
    };
  }

  async listGroups(query: ListHotelMatchGroupsQueryDto) {
    const em = this.variantRepository.getEntityManager() as SqlEntityManager;
    const reasons = query.reason ? [query.reason] : UNMATCHED_HOTEL_REASONS;
    const rows = await em.execute<MatchGroupRow[]>(
      `WITH grouped AS (
         SELECT coalesce(
                  max(v.id) FILTER (WHERE v.hotel_match IN (${REVIEWABLE_REASONS.map(
                    () => '?',
                  ).join(', ')})),
                  max(v.id)
                ) AS variant_id,
                count(*)::int AS occurrences
           FROM tour_variant_entity v JOIN tour_entity t ON t.id = v.tour_id
          WHERE v.hotel_id IS NULL AND v.source_status = ?
            AND t.source_status <> ?
            AND v.hotel_match IN (${reasons.map(() => '?').join(', ')})
            ${query.agencyId ? 'AND t.agency_id = ?' : ''}
            ${query.tourId ? 'AND t.id = ?' : ''}
            ${
              query.variantId
                ? `AND EXISTS (
                     SELECT 1 FROM tour_variant_entity source
                     JOIN tour_entity source_tour ON source_tour.id = source.tour_id
                     WHERE source.id = ?
                       AND source.hotel_name IS NOT DISTINCT FROM v.hotel_name
                       AND source_tour.destination_city_id IS NOT DISTINCT FROM t.destination_city_id
                   )`
                : ''
            }
          GROUP BY t.destination_city_id, v.hotel_name
       )
       SELECT *, count(*) OVER ()::int AS total,
              sum(occurrences) OVER ()::int AS option_count
         FROM grouped ORDER BY occurrences DESC, variant_id DESC
         LIMIT ? OFFSET ?`,
      [
        ...REVIEWABLE_REASONS,
        TourSourceStatus.ACTIVE,
        TourSourceStatus.REMOVED,
        ...reasons,
        ...(query.agencyId ? [query.agencyId] : []),
        ...(query.tourId ? [query.tourId] : []),
        ...(query.variantId ? [query.variantId] : []),
        query.limit ?? DEFAULT_PAGE_SIZE,
        query.offset ?? 0,
      ],
    );
    const variants = await em.find(
      TourVariantEntity,
      {
        id: { $in: rows.map(({ variant_id }) => variant_id) },
        hotel: null,
        hotelMatch: { $in: reasons },
        sourceStatus: TourSourceStatus.ACTIVE,
      },
      { populate: REVIEW_RELATIONS },
    );
    const byId = new Map(variants.map((variant) => [variant.id, variant]));
    const items = await Promise.all(
      rows.flatMap((row) => {
        const variant = byId.get(row.variant_id);
        if (!variant) return [];
        return [this.groupView(variant, row.occurrences, em)];
      }),
    );
    return {
      items,
      total: rows[0]?.total ?? 0,
      optionCount: rows[0]?.option_count ?? 0,
    };
  }

  private async groupView(
    variant: TourVariantEntity,
    occurrences: number,
    em: SqlEntityManager,
  ) {
    const option = optionView(variant);
    const city = variant.tour.destinationCity;
    const name = normalizeHotelName(variant.hotelName);
    const canConfirm =
      !!city &&
      REVIEWABLE_REASONS.includes(variant.hotelMatch) &&
      !!name &&
      !isVagueHotelText(name) &&
      variant.hotelName.length <= 200;
    const base = { ...option, occurrences, canConfirm };
    if (!canConfirm) return { ...base, suggestions: [] };
    const cityNames = await this.locations.cityNames(city.id, em);
    if (
      !titleNamesCity(variant.tour.title ?? '', cityNames) ||
      variant.tour.destinationResolution !== TourLocationResolution.RESOLVED
    ) {
      return { ...base, canConfirm: false, suggestions: [] };
    }

    const shorter = withoutCitySuffix(name, cityNames);
    const exact = await this.hotels.findExactInCity(
      city.id,
      [name, shorter],
      em,
    );
    const approved = (key: string) =>
      (exact.get(key) ?? []).filter(
        ({ status }) => status === HotelStatus.APPROVED,
      );
    const accepted = approved(name);
    if (accepted.length === 1) {
      return {
        ...base,
        confirmedHotel: candidateView(accepted[0]),
        suggestions: [],
      };
    }
    if (accepted.length > 1) {
      return {
        ...base,
        canConfirm: false,
        suggestions: accepted.slice(0, SUGGESTION_LIMIT).map(candidateView),
        suggestionReason: 'duplicate',
      };
    }
    const suffixMatches = approved(shorter);
    if (suffixMatches.length) {
      return {
        ...base,
        suggestions: suffixMatches
          .slice(0, SUGGESTION_LIMIT)
          .map(candidateView),
        suggestionReason: 'city_suffix',
      };
    }
    const matches =
      shorter.length >= 3 && !isVagueHotelText(shorter)
        ? await this.findSimilarNames(em, city.id, shorter)
        : [];
    return {
      ...base,
      suggestions: matches.map(candidateView),
      suggestionReason: 'shared_name',
    };
  }

  private async findSimilarNames(
    em: SqlEntityManager,
    cityId: number,
    name: string,
  ) {
    const rows = await em.execute<{ id: number }[]>(
      `SELECT DISTINCT h.id
         FROM hotels h JOIN hotel_aliases a ON a.hotel_id = h.id
        WHERE h.city_id = ? AND h.status = ?
          AND (' ' || a.normalized_name || ' ') LIKE ?
        ORDER BY h.id LIMIT ?`,
      [cityId, HotelStatus.APPROVED, contains(` ${name} `), SUGGESTION_LIMIT],
    );
    return em.find(
      HotelEntity,
      { id: { $in: rows.map(({ id }) => id) } },
      {
        orderBy: { name: 'ASC', id: 'ASC' },
      },
    );
  }

  async confirmGroup(variantId: number, dto: ConfirmCrawledHotelDto) {
    const em = this.variantRepository.getEntityManager() as SqlEntityManager;
    return em.transactional(async (tx) => {
      const variant = await tx.findOne(
        TourVariantEntity,
        {
          id: variantId,
          hotel: null,
          sourceStatus: TourSourceStatus.ACTIVE,
          hotelMatch: { $in: REVIEWABLE_REASONS },
          tour: { sourceStatus: { $ne: TourSourceStatus.REMOVED } },
        },
        { populate: ['tour', 'tour.destinationCity'] },
      );
      const name = normalizeHotelName(variant?.hotelName);
      const city = variant && (await this.hotelCity(variant.tour, tx));
      if (
        !variant ||
        variant.hotelName !== dto.hotelText ||
        !name ||
        isVagueHotelText(name) ||
        !city ||
        !('cityId' in city) ||
        city.cityId !== dto.cityId
      ) {
        throw new CodedConflictException(
          'tour.hotel_match.stale',
          'Reload the crawl review because its source name or city changed.',
        );
      }
      return this.hotels.addCrawledAlias(
        tx,
        city.cityId,
        dto.hotelId,
        dto.hotelText,
      );
    });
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

function candidateView({ id, name, address, origin }: HotelEntity) {
  return { id, name, address, origin };
}
