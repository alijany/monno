import { createHash } from 'node:crypto';
import { SqlEntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { CityEntity } from 'src/locations/city.entity';
import { CountryEntity } from 'src/locations/country.entity';
import { LocationResolverService } from 'src/locations/locations.resolver.service';
import { normalizeLocationName } from 'src/locations/locations.util.normalize';
import { ProvinceEntity } from 'src/locations/province.entity';
import {
  findDuplicateIds,
  toAdminHotel,
  toHotelCity,
} from '../hotel-admin.service';
import { HotelStatus } from '../hotel.constants';
import { HotelEntity } from '../hotel.entity';
import { normalizeHotelName } from '../hotel.util.normalize';
import {
  NamadOfficial,
  NamadReview,
  NamadSnapshot,
  NamadSourceRow,
  Point,
  namadRowSchema,
} from './namad-import.schema';
import { NamadImportRow } from './namad-import.types';
import { NamadLocalityEntity } from './namad-locality.entity';

const HOTEL_RELATIONS = [
  'city',
  'city.country',
  'city.province',
  'linkedTo',
  'proposedBy',
] as const;
// This radius flags outliers against the representative point, not city boundaries.
const CITY_REVIEW_RADIUS_KM = 30;
const PIN_CONFLICT_KM = 0.1;
const LOCATION_RELATIONS = ['country', 'province'] as const;
const normalized = normalizeLocationName;

interface CatalogValues {
  name: string;
  nameFa?: string;
  nameEn?: string;
  address?: string;
  website?: string;
  stars?: number;
}

export interface NamadRowPlan {
  result: NamadImportRow;
  hotel?: HotelEntity;
  city?: CityEntity;
  values?: CatalogValues;
  scopeKey?: string;
  mapping?: NamadLocalityEntity;
  pinRejected?: boolean;
}

@Injectable()
export class NamadImportPlanner {
  constructor(private readonly locations: LocationResolverService) {}

  async plan(
    em: SqlEntityManager,
    snapshot: NamadSnapshot,
    stored: NamadImportRow[] = [],
  ): Promise<NamadRowPlan[]> {
    const { rows, ...scope } = snapshot;
    const country = await em.findOne(CountryEntity, { iso2: 'IR' });
    const provinces = country
      ? await em.find(ProvinceEntity, { country: country.id })
      : [];
    const batch = rows.map((row) => namadRowSchema.safeParse(row));
    const validRows = batch.flatMap((row) => (row.success ? [row.data] : []));
    const plans: NamadRowPlan[] = [];

    for (const [index, parsed] of batch.entries()) {
      const previous = stored[index];
      if (previous?.appliedHotelId) {
        plans.push({ result: previous });
        continue;
      }
      if (!parsed.success) {
        plans.push({
          result: {
            ...emptyResult(index),
            category: 'invalid',
            reasons: ['invalid_row'],
            invalidFields: parsed.error.issues
              .map(({ path }) => path.join('.'))
              .filter(Boolean),
            revision: fingerprint(index),
          },
        });
        continue;
      }
      const row = parsed.data;
      const others = validRows.filter((other) => other !== row);
      plans.push(
        await this.planRow(
          em,
          { ...scope, row },
          index,
          others,
          previous?.decision,
          country,
          provinces,
        ),
      );
    }

    // Two reviewed rows must not claim one hotel or disagree on a shared mapping.
    for (const plan of plans) {
      if (!plan.result.decision || plan.result.appliedHotelId) continue;
      const clashingHotel =
        plan.hotel &&
        plans.some(
          (other) => other !== plan && other.hotel?.id === plan.hotel.id,
        );
      const clashingMapping =
        plan.scopeKey &&
        plans.some(
          (other) =>
            other !== plan &&
            other.scopeKey === plan.scopeKey &&
            other.result.decision?.cityId &&
            other.city &&
            other.city.id !== plan.city?.id,
        );
      if (clashingHotel || clashingMapping) {
        plan.result.category = 'pending';
        plan.result.reasons.push(
          clashingHotel ? 'identity_conflict' : 'locality_conflict',
        );
      }
    }
    return plans;
  }

  private async planRow(
    em: SqlEntityManager,
    official: NamadOfficial,
    index: number,
    others: NamadSourceRow[],
    decision: NamadReview | undefined,
    country: CountryEntity | null,
    provinces: ProvinceEntity[],
  ): Promise<NamadRowPlan> {
    const { row } = official;
    const result = {
      ...emptyResult(index),
      code: row.code || undefined,
      sourceRowId: sourceRowId(row),
      official,
      decision,
      countryId: country?.id,
    };
    const names = [row.title, row.titleEn]
      .map(normalizeHotelName)
      .filter(Boolean);
    if (!names.length) {
      result.category = 'invalid';
      result.reasons.push('name_missing');
    }
    if (!result.code) result.reasons.push('code_missing');
    if (!result.sourceRowId) result.reasons.push('row_id_missing');
    if (
      others.some(
        (other) =>
          (result.code && other.code === result.code) ||
          (result.sourceRowId && sourceRowId(other) === result.sourceRowId),
      )
    )
      result.reasons.push('identity_conflict');

    const existing =
      result.code &&
      (await em.findOne(
        HotelEntity,
        { namadCode: result.code },
        { populate: HOTEL_RELATIONS },
      ));
    const idOwner =
      result.sourceRowId &&
      (await em.findOne(HotelEntity, { namadRowId: result.sourceRowId }));
    const requested =
      decision?.hotelId &&
      (await em.findOne(
        HotelEntity,
        { id: decision.hotelId },
        { populate: HOTEL_RELATIONS },
      ));
    const hotel = existing || requested || undefined;
    if (hotel) result.hotel = toAdminHotel(hotel);
    if (
      (idOwner && idOwner.namadCode !== result.code) ||
      (existing && existing.namadRowId !== result.sourceRowId) ||
      (decision?.hotelId &&
        (!requested ||
          requested.status !== HotelStatus.APPROVED ||
          (existing && existing.id !== requested.id) ||
          (requested.namadCode && requested.namadCode !== result.code)))
    )
      result.reasons.push('identity_conflict');

    const previous = hotel?.namadOfficial;
    if (previous) {
      const observation =
        Date.parse(official.observedAt) - Date.parse(previous.observedAt);
      if (observation < 0) result.reasons.push('older_snapshot');
      if (
        observation === 0 &&
        officialFingerprint(official) !== officialFingerprint(previous)
      ) {
        result.reasons.push('identity_conflict');
      }
    }

    result.duplicateIds = await findDuplicateIds(
      em,
      [row.title, row.titleEn],
      hotel?.id,
    );
    if (
      !hotel &&
      !decision?.confirmDistinct &&
      (result.duplicateIds.length ||
        others.some((other) =>
          [other.title, other.titleEn]
            .map(normalizeHotelName)
            .some((name) => names.includes(name)),
        ))
    )
      result.reasons.push('possible_duplicate');
    if (
      existing &&
      result.duplicateIds.length &&
      !decision?.confirmDistinct &&
      !decision?.hotelId
    )
      result.reasons.push('possible_duplicate');

    const locality = await this.locality(
      em,
      official,
      result,
      decision,
      country,
      provinces,
      existing &&
        existing.namadRowId === result.sourceRowId &&
        official.parent.id &&
        official.child.id &&
        previous?.parent.id === official.parent.id &&
        previous.child.id === official.child.id
        ? existing.city
        : undefined,
    );
    const { city } = locality;
    if (
      city &&
      hotel &&
      city.id !== hotel.city.id &&
      (hotel.adminFields.includes('city') || requested || !decision?.cityId)
    ) {
      result.reasons.push('existing_city_conflict');
    }
    const pinRejected = await planPoint(
      em,
      result,
      row,
      hotel,
      city,
      decision,
      others,
    );
    if (decision?.defer) result.reasons.push('deferred');

    const values = catalogValues(row);
    if (result.category !== 'invalid') {
      result.category = result.reasons.length
        ? 'pending'
        : hotel
        ? changed(hotel, official, values, city, result.point, pinRejected)
          ? 'updated'
          : 'unchanged'
        : 'new';
    }
    result.reasons = [...new Set(result.reasons)];
    result.revision = fingerprint([
      result.category,
      result.reasons,
      result.duplicateIds,
      result.candidates.map((candidate) => candidate.id),
      hotel?.id,
      hotel?.updated_at,
      locality.mapping?.id,
      locality.mapping?.updated_at,
      city?.id,
      city?.updated_at,
      result.point?.latitude,
      result.point?.longitude,
      decision?.cityId,
      decision?.localityEvidence,
      decision?.hotelId,
      decision?.confirmDistinct,
      decision?.defer,
      decision?.reviewedBy,
      decision?.reviewedAt,
      pinDecisionFingerprint(decision?.pin),
    ]);
    return { result, hotel, values, pinRejected, ...locality };
  }

  private async locality(
    em: SqlEntityManager,
    official: NamadOfficial,
    result: NamadImportRow,
    decision: NamadReview | undefined,
    country: CountryEntity | null,
    provinces: ProvinceEntity[],
    verifiedCity?: CityEntity,
  ) {
    if (!country) {
      result.reasons.push('country_missing');
      return {};
    }
    const { parent, child, row } = official;
    const rawProvince =
      parent.level === 'province' ? parent.label : row.provinceTitle;
    const matchingProvinces = provinces.filter(
      (province) => rawProvince && matchesProvince(rawProvince, province),
    );
    const province =
      matchingProvinces.length === 1 ? matchingProvinces[0] : undefined;
    result.provinceId = province?.id;

    const scopeKey = fingerprint([
      parent.level,
      parent.id,
      normalized(parent.label),
      child.level,
      child.id,
      normalized(child.label),
      child.level === 'county' ? result.code : undefined,
    ]);
    const mapping = await em.findOne(
      NamadLocalityEntity,
      { scopeKey },
      {
        populate: ['city', 'city.country', 'city.province'],
      },
    );
    const selected = decision?.cityId
      ? await em.findOne(
          CityEntity,
          { id: decision.cityId },
          { populate: LOCATION_RELATIONS },
        )
      : mapping?.city ?? verifiedCity;
    const registeredCity = row.cityTitle?.trim();
    const address = readAddressLocality(row.addr);
    // The address distinguishes a tagged city from the county selector, even
    // when the registry's separate city field is empty.
    const addressConfirmsProvince =
      province &&
      [address.province, address.head].some(
        (label) => label && matchesProvince(label, province),
      );
    const addressSettlement =
      address.city &&
      (registeredCity
        ? normalized(address.city) === normalized(registeredCity)
        : addressConfirmsProvince)
        ? address.city
        : undefined;
    const scopeLabel =
      child.level === 'settlement' ? child.label : addressSettlement;
    const candidates =
      province && scopeLabel
        ? await this.locations.findExactCities(
            registeredCity || scopeLabel,
            country.id,
            province.id,
            em,
          )
        : [];
    result.candidates = candidates.map(toHotelCity).sort((a, b) => a.id - b.id);
    const city =
      selected ??
      (!decision?.cityId && !mapping && candidates.length === 1
        ? candidates[0]
        : undefined);
    if (city) result.city = toHotelCity(city);

    if (mapping && !selected && !decision?.cityId)
      result.reasons.push('mapped_city_missing');
    if (decision?.cityId && !selected) result.reasons.push('city_missing');
    if (!selected && !province) result.reasons.push('province_missing');
    if (!selected && child.level === 'county' && !scopeLabel)
      result.reasons.push('county_only');
    if (!selected && scopeLabel && province && !candidates.length)
      result.reasons.push('city_missing');
    if (!selected && candidates.length > 1)
      result.reasons.push('city_ambiguous');
    if (
      !selected &&
      (parent.level === 'freeZone' ||
        (!addressConfirmsProvince && !row.provinceTitle?.trim()) ||
        (!registeredCity && !addressSettlement))
    ) {
      result.reasons.push('locality_unreviewed');
    }

    if (
      city &&
      (city.country.id !== country.id ||
        (province &&
          city.province?.id !== province.id &&
          !(decision?.cityId && !city.province) &&
          !(mapping?.city?.id === city.id && !city.province)))
    ) {
      result.reasons.push('locality_conflict');
    }
    const cityLabels = [
      scopeLabel,
      child.level === 'settlement' ? registeredCity : undefined,
      address.city,
    ];
    const provinceLabels = [row.provinceTitle, address.province];
    const contradictoryProvince = provinceLabels.some(
      (label) =>
        normalized(label) &&
        ((province && !matchesProvince(label, province)) ||
          (city?.province && !matchesProvince(label, city.province))),
    );
    let contradictoryCity = false;
    if (city) {
      if (
        !address.city &&
        address.head &&
        !provinces.some((value) => matchesProvince(address.head, value))
      ) {
        const addressCities = await this.locations.findExactCities(
          address.head,
          country.id,
          undefined,
          em,
        );
        if (
          addressCities.length &&
          !addressCities.some((value) => value.id === city.id)
        )
          contradictoryCity = true;
      }
      for (const label of new Set(cityLabels.filter(Boolean))) {
        if (
          [city.nameFa, city.nameEn].some(
            (name) => normalized(name) === normalized(label),
          )
        )
          continue;
        const aliases = await this.locations.findExactCities(
          label,
          country.id,
          province?.id,
          em,
        );
        if (aliases.some((alias) => alias.id === city.id)) continue;
        // An explicitly reviewed spelling can differ from the city aliases.
        // A distinct known city, or a new conflicting registered/address label, needs review.
        if (
          aliases.length ||
          (label !== scopeLabel && label !== child.label && !decision?.cityId)
        ) {
          contradictoryCity = true;
        }
      }
    }
    if (contradictoryProvince || (contradictoryCity && !decision?.cityId)) {
      result.reasons.push('locality_conflict');
    }
    return { city, scopeKey, mapping };
  }
}

function emptyResult(index: number): NamadImportRow {
  return {
    index,
    category: 'pending',
    reasons: [],
    candidates: [],
    duplicateIds: [],
    revision: '',
  };
}

function matchesProvince(label: string, province: ProvinceEntity) {
  const key = normalized(label);
  return (
    !!key &&
    [province.nameFa, province.nameEn].some((name) => normalized(name) === key)
  );
}

function readAddressLocality(value?: string | null) {
  const parts = (value ?? '')
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .split(/[-،,]/)
    .map((part) => part.trim());
  const tag = (pattern: RegExp) =>
    parts.map((part) => part.match(pattern)?.[1]).find(Boolean);
  return {
    city: tag(/^(?:شهر(?:\s*[:：]\s*|\s+)|city\s*:\s*)(.+)$/i),
    province: tag(/^(?:استان(?:\s*[:：]\s*|\s+)|province\s*:\s*)(.+)$/i),
    head: parts[0],
  };
}

function sourceRowId(row: NamadSourceRow) {
  return row.id != null ? String(row.id).replace(/^0+(?=\d)/, '') : undefined;
}

function catalogValues(row: NamadSourceRow): CatalogValues {
  const name = row.title || row.titleEn;
  const stars = row.star ? Number(row.star) : NaN;
  return {
    name,
    nameFa:
      row.title && /[\u0600-\u06ff]/.test(row.title) ? row.title : undefined,
    nameEn: row.titleEn || undefined,
    address: row.addr?.trim() || undefined,
    website: webAddress(row.webSite),
    stars:
      Number.isInteger(stars) && stars >= 1 && stars <= 5 ? stars : undefined,
  };
}

function webAddress(value?: string | null) {
  if (!value?.trim()) return undefined;
  try {
    const url = new URL(
      value.trim().includes('://') ? value.trim() : `https://${value.trim()}`,
    );
    if (
      ['https:', 'http:'].includes(url.protocol) &&
      url.hostname.includes('.') &&
      !url.username &&
      !url.password &&
      url.href.length <= 255
    )
      return url.href;
  } catch {
    // The raw official value remains available in the evidence.
  }
  return undefined;
}

export function parseNamadPoint(value?: string | null): Point | undefined {
  const match = value
    ?.trim()
    .match(/^([+-]?\d+(?:\.\d+)?)\s*,\s*([+-]?\d+(?:\.\d+)?)$/);
  if (!match) return undefined;
  const [, lat, lng] = match;
  const point = { latitude: Number(lat), longitude: Number(lng) };
  return Math.abs(point.latitude) <= 90 && Math.abs(point.longitude) <= 180
    ? point
    : undefined;
}

export function distanceKm(a: Point, b: Point) {
  const radians = Math.PI / 180;
  const dLat = (a.latitude - b.latitude) * radians;
  const dLng = (a.longitude - b.longitude) * radians;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.latitude * radians) *
      Math.cos(b.latitude * radians) *
      Math.sin(dLng / 2) ** 2;
  return 12_742 * Math.asin(Math.sqrt(Math.min(1, h)));
}

async function planPoint(
  em: SqlEntityManager,
  result: NamadImportRow,
  row: NamadSourceRow,
  hotel: HotelEntity | undefined,
  city: CityEntity | undefined,
  decision: NamadReview | undefined,
  others: NamadSourceRow[],
) {
  const parsedPoint = parseNamadPoint(row.map);
  const defaultPoint =
    parsedPoint?.latitude === 0 && parsedPoint.longitude === 0;
  const rawPoint = defaultPoint ? undefined : parsedPoint;
  const hasMap = !!row.map?.trim() && !defaultPoint;
  const nearby = (point: Point) =>
    city && distanceKm(city, point) <= CITY_REVIEW_RADIUS_KM;
  const old =
    hotel?.latitude != null && hotel.longitude != null
      ? { latitude: hotel.latitude, longitude: hotel.longitude }
      : undefined;
  const same = (a: Point, b: Point) =>
    a.latitude === b.latitude && a.longitude === b.longitude;
  let issue: string | undefined;
  if (hasMap) {
    if (!rawPoint) issue = 'pin_invalid';
    else if (city && !nearby(rawPoint)) {
      issue = nearby({
        latitude: rawPoint.longitude,
        longitude: rawPoint.latitude,
      })
        ? 'pin_swapped'
        : 'pin_outside_city';
    } else if (
      city &&
      (others.some((other) => {
        const point = parseNamadPoint(other.map);
        return point && same(point, rawPoint);
      }) ||
        (await em.findOne(HotelEntity, {
          latitude: rawPoint.latitude,
          longitude: rawPoint.longitude,
          namadCode: { $ne: null },
          ...(hotel ? { id: { $ne: hotel.id } } : {}),
        })))
    )
      issue = 'pin_repeated';
    else if (old && distanceKm(old, rawPoint) > PIN_CONFLICT_KM)
      issue = 'pin_conflict';
  }

  result.point = old;
  result.pinEvidence = hotel?.pinEvidence ?? undefined;
  const choice = decision?.pin;
  const observedAt = result.official.observedAt;
  if (choice && typeof choice === 'object') {
    if (!nearby(choice) || (rawPoint && !issue && nearby(rawPoint))) {
      result.reasons.push('fallback_invalid');
    } else if (hotel?.adminFields.includes('location')) {
      result.reasons.push('manual_pin');
    } else {
      const { latitude, longitude, source, precision, reference, comparison } =
        choice;
      result.point = { latitude, longitude };
      result.pinEvidence = {
        source,
        precision,
        reference,
        comparison,
        reviewState: 'reviewed',
        observedAt: decision.reviewedAt ?? observedAt,
        reviewedBy: decision.reviewedBy,
      };
    }
    return hasMap;
  }
  if (
    old &&
    city &&
    hotel.city.id !== city.id &&
    !nearby(old) &&
    choice !== 'namad'
  ) {
    result.reasons.push('existing_pin_outside_city');
  }
  if (choice === 'keep') return hasMap || defaultPoint;
  if (
    hotel?.namadOfficial?.pinRejected &&
    hotel.namadOfficial.row.map === row.map &&
    hotel.city.id === city?.id &&
    !choice
  )
    return hasMap || defaultPoint;
  if (choice === 'namad' && hotel?.adminFields.includes('location')) {
    result.reasons.push('manual_pin');
    return false;
  }
  const explicitlyAccepted =
    choice === 'namad' &&
    rawPoint &&
    nearby(rawPoint) &&
    (!issue || issue === 'pin_repeated' || issue === 'pin_conflict');
  if (issue && !explicitlyAccepted) result.reasons.push(issue);
  if (choice === 'namad' && !rawPoint && !issue)
    result.reasons.push('pin_invalid');
  if (
    rawPoint &&
    nearby(rawPoint) &&
    !hotel?.adminFields.includes('location') &&
    (explicitlyAccepted || (!old && !issue))
  ) {
    result.point = rawPoint;
    result.pinEvidence = {
      source: 'namad',
      precision: 'property',
      observedAt,
      reference: result.sourceRowId,
      reviewState: explicitlyAccepted ? 'reviewed' : 'validated',
      reviewedBy: decision?.reviewedBy,
    };
  }
  return false;
}

function changed(
  hotel: HotelEntity,
  official: NamadOfficial,
  values: CatalogValues,
  city: CityEntity | undefined,
  point: Point | undefined,
  pinRejected: boolean,
) {
  if (
    !hotel.namadOfficial ||
    officialFingerprint(hotel.namadOfficial) !==
      officialFingerprint(official) ||
    !!hotel.namadOfficial.pinRejected !== pinRejected ||
    hotel.city.id !== city?.id ||
    (hotel.latitude ?? undefined) !== point?.latitude ||
    (hotel.longitude ?? undefined) !== point?.longitude
  ) {
    return true;
  }
  return Object.entries(values).some(
    ([field, value]) =>
      value != null &&
      !hotel.adminFields.includes(field as keyof CatalogValues) &&
      hotel[field] !== value,
  );
}

function officialFingerprint(official: NamadOfficial) {
  const { parent, child, row } = official;
  return fingerprint([
    parent.id ?? null,
    parent.label,
    parent.level,
    child.id ?? null,
    child.label,
    child.level,
    ...Object.keys(namadRowSchema.shape).map((key) => row[key] ?? null),
  ]);
}

function fingerprint(data: unknown) {
  return createHash('sha256').update(JSON.stringify(data)).digest('hex');
}

function pinDecisionFingerprint(pin: NamadReview['pin']) {
  if (!pin || typeof pin === 'string') return pin;
  return [
    pin.source,
    pin.latitude,
    pin.longitude,
    pin.precision,
    pin.reference,
    pin.comparison,
  ];
}
