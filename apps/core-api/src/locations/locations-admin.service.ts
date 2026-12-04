import { randomUUID } from 'crypto';
import { EntityRepository, LockMode } from '@mikro-orm/core';
import { InjectRepository } from '@mikro-orm/nestjs/mikro-orm.common';
import { SqlEntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import {
  CodedBadRequestException,
  CodedNotFoundException,
} from 'src/libs/error/error.exception.coded';
import { CityEntity } from './city.entity';
import { CountryEntity } from './country.entity';
import {
  AdminCity,
  AdminCityDetail,
  AdminCountry,
  CityAliasDto,
  CreateCityDto,
  ListAdminCitiesQueryDto,
  UpdateCityDto,
  UpdateCountryDto,
} from './dtos/locations-admin.dto';
import { LocationAliasEntity } from './location-alias.entity';
import {
  CityOverridableField,
  LocationAliasSource,
} from './locations.constants';
import {
  countLiveTours,
  LiveTourCounts,
  toLocationCountry,
  toLocationProvince,
} from './locations.service';
import { normalizeLocationName } from './locations.util.normalize';
import { ProvinceEntity } from './province.entity';

/**
 * The platform admin's city editor (docs/engine/locations.md §Managing cities).
 * A city and its form-owned aliases are always saved in one transaction, so the
 * picker and the resolver never see one without the other.
 */
@Injectable()
export class LocationsAdminService {
  constructor(
    @InjectRepository(CityEntity)
    private readonly cityRepository: EntityRepository<CityEntity>,
  ) {}

  async listCities(query: ListAdminCitiesQueryDto) {
    const { page = 0, limit = 20 } = query;
    const conditions: string[] = [];
    const params: unknown[] = [];

    const q = query.q?.trim();
    if (q) {
      // Canonical columns as well as aliases: a city whose import stopped
      // before the alias stage must still be findable here.
      conditions.push(
        `(c.name_en ILIKE ? OR c.name_fa ILIKE ? OR c.id IN (
            SELECT a.city_id FROM location_aliases a
             WHERE a.normalized_name LIKE ?))`,
      );
      // A query that is only a stripped prefix ("شهر") matches no alias.
      const normalized = normalizeLocationName(q) || q;
      params.push(contains(q), contains(q), contains(normalized));
    }
    if (query.countryId) {
      conditions.push('c.country_id = ?');
      params.push(query.countryId);
    }
    if (query.provinceId) {
      conditions.push('c.province_id = ?');
      params.push(query.provinceId);
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const [{ total }] = await this.em.execute<{ total: number }[]>(
      `SELECT count(*)::int AS total FROM location_cities c ${where}`,
      params,
    );
    const rows = await this.em.execute<{ id: number }[]>(
      `SELECT c.id FROM location_cities c ${where}
        ORDER BY c.population DESC, c.id LIMIT ? OFFSET ?`,
      [...params, limit, page * limit],
    );
    const cities = await this.cityRepository.find(
      { id: { $in: rows.map((row) => row.id) } },
      { populate: ['country', 'province'] },
    );
    const byId = new Map(cities.map((city) => [city.id, city]));

    return {
      items: rows.map((row) => toAdminCity(byId.get(row.id))),
      meta: { page, limit, total, pageCount: Math.ceil(total / limit) },
    };
  }

  async getCity(id: number): Promise<AdminCityDetail> {
    const city = await this.cityRepository.findOne(
      { id },
      { populate: ['country', 'province'], refresh: true },
    );
    if (!city) throw cityNotFound(id);
    const aliases = await this.em.find(
      LocationAliasEntity,
      { city: id, source: LocationAliasSource.OPERATOR },
      { orderBy: { id: 'ASC' }, refresh: true },
    );
    return {
      ...toAdminCity(city),
      aliases: aliases.map(({ name, language }) => ({
        name,
        language: language as CityAliasDto['language'],
      })),
    };
  }

  async createCity(dto: CreateCityDto): Promise<AdminCityDetail> {
    const id = await this.em.transactional(async (tx) => {
      const country = await findCountry(tx, dto.countryId);
      const city = tx.create(CityEntity, {
        manualKey: randomUUID(),
        overriddenFields: [],
        country,
        province: await findProvince(tx, dto.provinceId, country.id),
        nameEn: dto.nameEn,
        nameFa: dto.nameFa,
        latitude: dto.latitude,
        longitude: dto.longitude,
        population: dto.population ?? 0,
        timezone: dto.timezone,
        searchPriority: dto.searchPriority ?? 0,
      });
      await tx.persistAndFlush(city);
      await syncAliases(tx, city, dto.aliases ?? []);
      return city.id;
    });
    return this.getCity(id);
  }

  /**
   * The row lock orders this against an import's upsert of the same city:
   * whichever commits first, the override is in place for the other.
   */
  async updateCity(id: number, dto: UpdateCityDto): Promise<AdminCityDetail> {
    await this.em.transactional(async (tx) => {
      const city = await tx.findOne(
        CityEntity,
        { id },
        { lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true },
      );
      if (!city) throw cityNotFound(id);

      const edited = new Set<CityOverridableField>(city.overriddenFields);
      if (dto.countryId !== undefined || dto.provinceId !== undefined) {
        const country = await findCountry(tx, dto.countryId ?? city.country.id);
        // A province never outlives the country it was chosen in.
        const provinceId =
          dto.provinceId !== undefined || country.id !== city.country.id
            ? dto.provinceId
            : city.province?.id;
        city.province =
          (await findProvince(tx, provinceId, country.id)) ?? null;
        city.country = country;
        edited.add('country').add('province');
      }
      for (const field of [
        'nameEn',
        'nameFa',
        'latitude',
        'longitude',
        'timezone',
      ] as const) {
        if (dto[field] === undefined) continue;
        Object.assign(city, { [field]: dto[field] });
        edited.add(field);
      }
      if (dto.population !== undefined) {
        city.population = dto.population ?? 0;
        edited.add('population');
      }
      // Not GeoNames data, so never an override: no import writes it.
      if (dto.searchPriority !== undefined) {
        city.searchPriority = dto.searchPriority;
      }
      // No import touches a manual city, so it has nothing to override.
      if (!city.manualKey) city.overriddenFields = [...edited];

      await tx.flush();
      await syncAliases(tx, city, dto.aliases);
    });
    return this.getCity(id);
  }

  /** Every country, for the suggestion-priority list; ~250 rows. */
  async listCountries(): Promise<AdminCountry[]> {
    const [countries, live] = await Promise.all([
      this.em.find(CountryEntity, {}, { orderBy: { nameEn: 'ASC' } }),
      countLiveTours(this.em),
    ]);
    return countries.map((country) => toAdminCountry(country, live));
  }

  async updateCountry(
    id: number,
    dto: UpdateCountryDto,
  ): Promise<AdminCountry> {
    const country = await this.em.findOne(CountryEntity, { id });
    if (!country) {
      throw new CodedNotFoundException(
        'location.country.not_found',
        `Country ${id} not found`,
      );
    }
    country.searchPriority = dto.searchPriority;
    await this.em.flush();
    return toAdminCountry(country, await countLiveTours(this.em));
  }

  private get em(): SqlEntityManager {
    return this.cityRepository.getEntityManager() as SqlEntityManager;
  }
}

/**
 * Rewrite the aliases the form owns. Canonical rows cover the names the form
 * set — both on a manual city, only overridden ones on an imported city, whose
 * other names the importer indexes. Provider rows are never touched here.
 */
async function syncAliases(
  tx: SqlEntityManager,
  city: CityEntity,
  operatorAliases?: CityAliasDto[],
): Promise<void> {
  const ownsName = (field: CityOverridableField) =>
    !!city.manualKey || city.overriddenFields.includes(field);

  await replaceAliases(tx, city, LocationAliasSource.CANONICAL, [
    ...(ownsName('nameEn')
      ? [{ name: city.nameEn, language: 'en' as const }]
      : []),
    ...(ownsName('nameFa') && city.nameFa
      ? [{ name: city.nameFa, language: 'fa' as const }]
      : []),
  ]);
  if (operatorAliases) {
    await replaceAliases(
      tx,
      city,
      LocationAliasSource.OPERATOR,
      operatorAliases,
    );
  }
}

async function replaceAliases(
  tx: SqlEntityManager,
  city: CityEntity,
  source: LocationAliasSource,
  aliases: CityAliasDto[],
): Promise<void> {
  await tx.nativeDelete(LocationAliasEntity, { city: city.id, source });
  const seen = new Set<string>();
  for (const { name, language } of aliases) {
    const normalizedName = normalizeLocationName(name);
    if (!normalizedName || seen.has(normalizedName)) continue;
    seen.add(normalizedName);
    tx.create(
      LocationAliasEntity,
      {
        normalizedName,
        name,
        language,
        source,
        city,
        isPreferred: source === LocationAliasSource.CANONICAL,
      },
      { persist: true },
    );
  }
  await tx.flush();
}

async function findCountry(
  tx: SqlEntityManager,
  id: number,
): Promise<CountryEntity> {
  const country = await tx.findOne(CountryEntity, { id });
  if (!country) {
    throw new CodedBadRequestException(
      'location.country.not_found',
      `Country ${id} not found`,
    );
  }
  return country;
}

async function findProvince(
  tx: SqlEntityManager,
  id: number | null | undefined,
  countryId: number,
): Promise<ProvinceEntity | undefined> {
  if (id === undefined || id === null) return undefined;
  const province = await tx.findOne(ProvinceEntity, {
    id,
    country: countryId,
  });
  if (!province) {
    throw new CodedBadRequestException(
      'location.province.not_in_country',
      `Province ${id} does not belong to country ${countryId}`,
    );
  }
  return province;
}

function cityNotFound(id: number) {
  return new CodedNotFoundException(
    'location.city.not_found',
    `City ${id} not found`,
  );
}

/** A LIKE pattern in which the reader's own `%` and `_` are literal. */
function contains(text: string): string {
  return `%${text.replace(/[\\%_]/g, '\\$&')}%`;
}

function toAdminCity(city: CityEntity): AdminCity {
  return {
    id: city.id,
    source: city.manualKey ? 'manual' : 'geonames',
    nameEn: city.nameEn,
    nameFa: city.nameFa ?? undefined,
    country: toLocationCountry(city.country),
    province: city.province ? toLocationProvince(city.province) : undefined,
    latitude: city.latitude,
    longitude: city.longitude,
    population: city.population,
    timezone: city.timezone ?? undefined,
    overriddenFields: city.overriddenFields,
    searchPriority: city.searchPriority,
  };
}

function toAdminCountry(
  country: CountryEntity,
  live: LiveTourCounts,
): AdminCountry {
  return {
    ...toLocationCountry(country),
    searchPriority: country.searchPriority,
    liveTours: live.byCountry.get(country.id) ?? 0,
  };
}
