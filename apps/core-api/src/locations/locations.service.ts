import { EntityRepository } from '@mikro-orm/core';
import { InjectRepository } from '@mikro-orm/nestjs/mikro-orm.common';
import { Injectable } from '@nestjs/common';
import { CityEntity } from './city.entity';
import { CountryEntity } from './country.entity';
import {
  LocationCity,
  LocationCountry,
  LocationProvince,
  ListCountriesQueryDto,
  ListProvincesQueryDto,
  SearchCitiesQueryDto,
} from './dtos/locations.dto';
import { CITY_SEARCH_DEFAULT_LIMIT } from './locations.constants';
import { normalizeLocationName } from './locations.util.normalize';
import { ProvinceEntity } from './province.entity';

/**
 * Read model over the GeoNames-seeded reference data (docs/engine/e9-locations.md).
 * Purely a lookup surface — rows are written only by `tools/import-geonames.ts`,
 * never through this service (see the doc for why that must stay a separate,
 * manually-run script).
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

    // Params bind positionally, so they are collected in the order the `?`
    // placeholders appear below: prefix, [filters], exact, limit.
    const params: unknown[] = [`${normalized}%`];
    let filter = '';
    if (query.countryId) {
      filter += ` AND c.country_id = ?`;
      params.push(query.countryId);
    }
    if (query.provinceId) {
      filter += ` AND c.province_id = ?`;
      params.push(query.provinceId);
    }
    params.push(normalized, limit);

    const ranked = await this.em()
      .getConnection()
      .execute<{ id: number }[]>(
        `SELECT c.id
         FROM location_aliases a
         JOIN location_cities c ON c.id = a.city_id
        WHERE a.normalized_name LIKE ?${filter}
        GROUP BY c.id, c.population
        ORDER BY bool_or(a.normalized_name = ?) DESC, c.population DESC
        LIMIT ?`,
        params,
      );
    if (!ranked.length) return [];

    const ids = ranked.map((row) => row.id);
    const cities = await this.cityRepository.find({ id: { $in: ids } });
    // `find` returns rows in whatever order Postgres chose; restore the rank.
    const byId = new Map(cities.map((city) => [city.id, city]));
    return ids
      .map((id) => byId.get(id))
      .filter((city): city is CityEntity => !!city)
      .map(toLocationCity);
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

function toLocationCountry(country: CountryEntity): LocationCountry {
  return {
    id: country.id,
    iso2: country.iso2,
    iso3: country.iso3,
    nameEn: country.nameEn,
    nameFa: country.nameFa,
  };
}

function toLocationProvince(province: ProvinceEntity): LocationProvince {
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
