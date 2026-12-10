import { EntityManager, EntityRepository, raw, wrap } from '@mikro-orm/core';
import { InjectRepository } from '@mikro-orm/nestjs/mikro-orm.common';
import { SqlEntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { TourEntity } from 'src/tour/tour.entity';
import { publicVisibilityWhere } from 'src/tour/tour.visibility';
import { CityEntity } from './city.entity';
import { CountryEntity } from './country.entity';
import {
  LocationCity,
  LocationName,
  LocationCountry,
  LocationPlace,
  LocationProvince,
  ListCountriesQueryDto,
  ListProvincesQueryDto,
  SearchCitiesQueryDto,
  SearchPlacesQueryDto,
} from './dtos/locations.dto';
import {
  CITY_SEARCH_DEFAULT_LIMIT,
  PLACE_SEARCH_DEFAULT_LIMIT,
} from './locations.constants';
import { normalizeLocationName } from './locations.util.normalize';
import { PlaceCandidate, rankPlaces } from './locations.util.place-ranking';
import { ProvinceEntity } from './province.entity';

/** One ranked match: which place, and whether a name equalled the query. */
interface RankedMatch {
  id: number;
  exact: boolean;
}

/** A matching place as its candidate query returns it. */
interface PlaceMatchRow {
  id: number;
  exact: boolean;
  search_priority: number;
  population: number;
  match_length: number;
}

/** Live tours per destination, keyed by place id. */
export interface LiveTourCounts {
  byCity: Map<number, number>;
  byCountry: Map<number, number>;
}

/**
 * Tours the public listing shows, counted per destination city and country, in
 * every content language. Derived from `publicVisibilityWhere()` rather than a
 * copy of it, so a suggestion's "has tours" cannot disagree with the listing
 * it leads to. A city-resolved tour also carries its country, so it counts
 * toward both.
 */
export async function countLiveTours(
  em: EntityManager,
): Promise<LiveTourCounts> {
  const rows = await (em as SqlEntityManager)
    .createQueryBuilder(TourEntity, 't')
    .select(['t.destinationCity', 't.destinationCountry'])
    .addSelect(raw('count(*) as total'))
    .where(publicVisibilityWhere())
    .andWhere({ destinationCountry: { $ne: null } })
    .groupBy(['t.destinationCity', 't.destinationCountry'])
    // Unmapped, so rows keep their column names.
    .execute<
      {
        destination_city_id: number | null;
        destination_country_id: number;
        total: string;
      }[]
    >('all', false);

  const counts: LiveTourCounts = { byCity: new Map(), byCountry: new Map() };
  const add = (map: Map<number, number>, id: number, total: number) =>
    map.set(id, (map.get(id) ?? 0) + total);
  for (const row of rows) {
    const total = Number(row.total);
    if (row.destination_city_id) {
      add(counts.byCity, Number(row.destination_city_id), total);
    }
    add(counts.byCountry, Number(row.destination_country_id), total);
  }
  return counts;
}

/**
 * Read model over the GeoNames-seeded reference data (docs/engine/e9-locations.md).
 * Purely a lookup surface — rows are written by the GeoNames importer and by
 * `LocationsAdminService`, never through this service.
 */
@Injectable()
export class LocationsService {
  constructor(
    @InjectRepository(CountryEntity)
    private readonly countryRepository: EntityRepository<CountryEntity>,
    @InjectRepository(ProvinceEntity)
    private readonly provinceRepository: EntityRepository<ProvinceEntity>,
    @InjectRepository(CityEntity)
    private readonly cityRepository: EntityRepository<CityEntity>,
  ) {}

  async listCountries(
    query: ListCountriesQueryDto,
  ): Promise<LocationCountry[]> {
    const where = query.q ? this.nameFilter(query.q) : {};
    const countries = await this.countryRepository.find(where, {
      orderBy: { nameEn: 'ASC' },
    });
    return countries.map(toLocationCountry);
  }

  async listProvinces(
    query: ListProvincesQueryDto,
  ): Promise<LocationProvince[]> {
    const provinces = await this.provinceRepository.find(
      { country: query.countryId },
      { orderBy: { nameEn: 'ASC' } },
    );
    return provinces.map(toLocationProvince);
  }

  /**
   * Typeahead over the **alias index**, not the canonical name columns.
   *
   * That distinction matters: only ~29k of ~171k cities have a `nameFa`, so a
   * canonical-column search finds almost nothing in Persian — کیش (Kish)
   * included. The alias table carries every fa/en surface form GeoNames knows,
   * which is what makes the picker usable in both languages.
   *
   * Ranked exact-match-first, then by population, so typing a city's full name
   * surfaces it even when larger places share its prefix (searching "Kish"
   * must not bury Kish under Kishiwada and Kishangarh).
   */
  async searchCities(query: SearchCitiesQueryDto): Promise<LocationCity[]> {
    const limit = query.limit ?? CITY_SEARCH_DEFAULT_LIMIT;

    if (!query.q) {
      const where: Record<string, unknown> = {};
      if (query.countryId) where.country = query.countryId;
      if (query.provinceId) where.province = query.provinceId;
      const cities = await this.cityRepository.find(where, {
        orderBy: { population: 'DESC' },
        limit,
        populate: ['country', 'province'],
      });
      return cities.map(toLocationCity);
    }

    const normalized = normalizeLocationName(query.q);
    if (!normalized) return [];

    const ranked = await this.rankCities(normalized, query, limit);
    if (!ranked.length) return [];

    const cities = await this.loadInOrder(ranked, (ids) =>
      this.findCities(ids),
    );
    return cities.map(toLocationCity);
  }

  /**
   * The destination box's suggestions: countries and cities in one list,
   * through the same alias index as {@link searchCities}. Places a name
   * *equals* the query come first, then places that start with it; inside
   * each, admin priority, then live tours, then country before city, then
   * population (`rankPlaces`).
   */
  async searchPlaces(query: SearchPlacesQueryDto): Promise<LocationPlace[]> {
    const normalized = normalizeLocationName(query.q);
    if (!normalized) return [];
    const limit = query.limit ?? PLACE_SEARCH_DEFAULT_LIMIT;

    const live = await countLiveTours(this.em());
    const [countryRows, cityRows] = await Promise.all([
      this.matchCountries(normalized),
      this.matchCities(normalized, [...live.byCity.keys()], limit),
    ]);
    const candidate =
      (kind: PlaceCandidate['kind'], tours: Map<number, number>) =>
      (row: PlaceMatchRow): PlaceCandidate => ({
        kind,
        id: row.id,
        exact: row.exact,
        searchPriority: row.search_priority,
        liveTours: tours.get(row.id) ?? 0,
        population: row.population,
        matchLength: row.match_length,
      });
    const ranked = rankPlaces(
      [
        ...countryRows.map(candidate('country', live.byCountry)),
        ...cityRows.map(candidate('city', live.byCity)),
      ],
      limit,
    );

    const idsOf = (kind: PlaceCandidate['kind']) =>
      ranked.filter((place) => place.kind === kind).map((place) => place.id);
    const [countries, cities] = await Promise.all([
      this.countryRepository.find({ id: { $in: idsOf('country') } }),
      this.findCities(idsOf('city')),
    ]);
    const byKey = new Map<string, CountryEntity | CityEntity>([
      ...countries.map((row) => [`country:${row.id}`, row] as const),
      ...cities.map((row) => [`city:${row.id}`, row] as const),
    ]);
    return ranked.flatMap((place) => {
      const row = byKey.get(`${place.kind}:${place.id}`);
      return row ? [toPlace(place.kind, row)] : [];
    });
  }

  /**
   * Every country with a matching alias. There are only ~250, so all of them
   * are ranked rather than cut off first.
   */
  private matchCountries(normalized: string): Promise<PlaceMatchRow[]> {
    return this.em()
      .getConnection()
      .execute<PlaceMatchRow[]>(
        `SELECT co.id, bool_or(a.normalized_name = ?) AS exact,
                co.search_priority, 0 AS population,
                min(length(a.normalized_name))::int AS match_length
           FROM location_aliases a
           JOIN location_countries co ON co.id = a.country_id
          WHERE a.normalized_name LIKE ?
          GROUP BY co.id`,
        [normalized, startsWith(normalized)],
      );
  }

  /**
   * The cities that can reach the first `limit` suggestions. One letter
   * matches thousands, so the plain matches are cut to the best `limit` by
   * every key except tours, which only lift a city. Cities that could be
   * lifted (live tours, or a raised priority) are always kept.
   */
  private matchCities(
    normalized: string,
    liveCityIds: number[],
    limit: number,
  ): Promise<PlaceMatchRow[]> {
    return this.em()
      .getConnection()
      .execute<PlaceMatchRow[]>(
        `WITH matches AS (
           SELECT c.id, bool_or(a.normalized_name = ?) AS exact,
                  c.search_priority, c.population,
                  min(length(a.normalized_name))::int AS match_length
             FROM location_aliases a
             JOIN location_cities c ON c.id = a.city_id
            WHERE a.normalized_name LIKE ?
            GROUP BY c.id
         )
         SELECT * FROM matches
          WHERE search_priority > 0 OR id = ANY(?::int[])
         UNION
         (SELECT * FROM matches
           ORDER BY exact DESC, search_priority DESC, population DESC, id
           LIMIT ?)`,
        [
          normalized,
          startsWith(normalized),
          `{${liveCityIds.join(',')}}`,
          limit,
        ],
      );
  }

  /**
   * Cities with an alias starting with `normalized`: exact matches first,
   * then by population, so typing a city's full name surfaces it even when
   * larger places share its prefix.
   */
  private async rankCities(
    normalized: string,
    filters: Pick<SearchCitiesQueryDto, 'countryId' | 'provinceId'>,
    limit: number,
  ): Promise<RankedMatch[]> {
    // Params bind positionally, so they are collected in the order the `?`
    // placeholders appear below: exact, prefix, [filters], limit.
    const params: unknown[] = [normalized, startsWith(normalized)];
    let filter = '';
    if (filters.countryId) {
      filter += ` AND c.country_id = ?`;
      params.push(filters.countryId);
    }
    if (filters.provinceId) {
      filter += ` AND c.province_id = ?`;
      params.push(filters.provinceId);
    }
    params.push(limit);

    return this.em()
      .getConnection()
      .execute<RankedMatch[]>(
        `SELECT c.id, bool_or(a.normalized_name = ?) AS exact
           FROM location_aliases a
           JOIN location_cities c ON c.id = a.city_id
          WHERE a.normalized_name LIKE ?${filter}
          GROUP BY c.id, c.population
          ORDER BY exact DESC, c.population DESC, c.id
          LIMIT ?`,
        params,
      );
  }

  /** With the province and country loaded, so a suggestion can name them. */
  private findCities(ids: number[]): Promise<CityEntity[]> {
    return this.cityRepository.find(
      { id: { $in: ids } },
      { populate: ['country', 'province'] },
    );
  }

  /** `find` returns rows in whatever order Postgres chose; keep the rank. */
  private async loadInOrder<T extends { id: number }>(
    matches: RankedMatch[],
    load: (ids: number[]) => Promise<T[]>,
  ): Promise<T[]> {
    if (!matches.length) return [];
    const rows = await load(matches.map((match) => match.id));
    const byId = new Map(rows.map((row) => [row.id, row]));
    return matches.map((match) => byId.get(match.id)).filter((row) => !!row);
  }

  private em() {
    return this.cityRepository.getEntityManager();
  }

  /** Countries are few and always carry both names, so a column scan is fine. */
  private nameFilter(q: string): Record<string, unknown> {
    const prefix = `${q}%`;
    return {
      $or: [{ nameEn: { $ilike: prefix } }, { nameFa: { $ilike: prefix } }],
    };
  }
}

/** A LIKE prefix pattern in which the reader's own `%` and `_` are literal. */
function startsWith(text: string): string {
  return `${text.replace(/[\\%_]/g, '\\$&')}%`;
}

function toPlace(
  kind: LocationPlace['kind'],
  place: { id: number; nameEn: string; nameFa?: string },
): LocationPlace {
  return { kind, id: place.id, nameEn: place.nameEn, nameFa: place.nameFa };
}

export function toLocationCountry(country: CountryEntity): LocationCountry {
  return {
    id: country.id,
    iso2: country.iso2,
    iso3: country.iso3,
    nameEn: country.nameEn,
    nameFa: country.nameFa,
  };
}

export function toLocationProvince(province: ProvinceEntity): LocationProvince {
  return {
    id: province.id,
    countryId: province.country.id,
    nameEn: province.nameEn,
    nameFa: province.nameFa,
  };
}

export function toLocationCity(city: CityEntity): LocationCity {
  return {
    id: city.id,
    countryId: city.country.id,
    provinceId: city.province?.id,
    nameEn: city.nameEn,
    nameFa: city.nameFa,
    latitude: city.latitude,
    longitude: city.longitude,
    population: city.population,
    province: loadedName(city.province),
    country: loadedName(city.country),
  };
}

/** A related place's names, when the caller loaded it; never a lazy query. */
function loadedName(
  place: Pick<CountryEntity, 'nameEn' | 'nameFa'> | undefined,
): LocationName | undefined {
  if (!place || !wrap(place).isInitialized()) return undefined;
  return { nameEn: place.nameEn, nameFa: place.nameFa };
}
