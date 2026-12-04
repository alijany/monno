import { EntityRepository } from '@mikro-orm/core';
import { InjectRepository } from '@mikro-orm/nestjs/mikro-orm.common';
import { Injectable } from '@nestjs/common';
import { CityEntity } from './city.entity';
import { CountryEntity } from './country.entity';
import {
  LocationCity,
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
import { ProvinceEntity } from './province.entity';

/**
 * How many countries that only *start with* the query a place search shows
 * ahead of the cities. Without a cap, one typed letter would fill the list
 * with countries and hide every city.
 */
const PLACE_SEARCH_PREFIX_COUNTRIES = 2;

/** One ranked match: which place, and whether a name equalled the query. */
interface RankedMatch {
  id: number;
  exact: boolean;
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
   * The destination box's suggestions: countries and cities in one ranked
   * list, through the same alias index as {@link searchCities}.
   *
   * 1. Places a name *equals* the query: a country before a city, so "عمان"
   *    offers Oman before the village of 'Omman.
   * 2. Up to {@link PLACE_SEARCH_PREFIX_COUNTRIES} countries that start with
   *    it, the shortest matching name first, as the closest to complete.
   * 3. Cities that start with it, the most populous first.
   */
  async searchPlaces(query: SearchPlacesQueryDto): Promise<LocationPlace[]> {
    const normalized = normalizeLocationName(query.q);
    if (!normalized) return [];
    const limit = query.limit ?? PLACE_SEARCH_DEFAULT_LIMIT;

    const countryMatches = await this.rankCountries(normalized, limit);
    const cityMatches = await this.rankCities(normalized, {}, limit);
    const countries = new Map(
      (
        await this.loadInOrder(countryMatches, (ids) =>
          this.countryRepository.find({ id: { $in: ids } }),
        )
      ).map((country) => [country.id, country]),
    );
    const cities = new Map(
      (await this.loadInOrder(cityMatches, (ids) => this.findCities(ids))).map(
        (city) => [city.id, city],
      ),
    );

    const country = (match: RankedMatch) =>
      countries.has(match.id)
        ? [toPlace('country', countries.get(match.id))]
        : [];
    const city = (match: RankedMatch) =>
      cities.has(match.id) ? [toPlace('city', cities.get(match.id))] : [];

    return [
      ...countryMatches.filter((m) => m.exact).flatMap(country),
      ...cityMatches.filter((m) => m.exact).flatMap(city),
      ...countryMatches
        .filter((m) => !m.exact)
        .slice(0, PLACE_SEARCH_PREFIX_COUNTRIES)
        .flatMap(country),
      ...cityMatches.filter((m) => !m.exact).flatMap(city),
    ].slice(0, limit);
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

  /** Countries with an alias starting with `normalized`; see {@link searchPlaces}. */
  private rankCountries(
    normalized: string,
    limit: number,
  ): Promise<RankedMatch[]> {
    return this.em()
      .getConnection()
      .execute<RankedMatch[]>(
        `SELECT a.country_id AS id, bool_or(a.normalized_name = ?) AS exact
           FROM location_aliases a
          WHERE a.country_id IS NOT NULL AND a.normalized_name LIKE ?
          GROUP BY a.country_id
          ORDER BY exact DESC, min(length(a.normalized_name)), a.country_id
          LIMIT ?`,
        [normalized, startsWith(normalized), limit],
      );
  }

  private findCities(ids: number[]): Promise<CityEntity[]> {
    return this.cityRepository.find({ id: { $in: ids } });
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

function toLocationCity(city: CityEntity): LocationCity {
  return {
    id: city.id,
    countryId: city.country.id,
    provinceId: city.province?.id,
    nameEn: city.nameEn,
    nameFa: city.nameFa,
    latitude: city.latitude,
    longitude: city.longitude,
    population: city.population,
  };
}
