import { EntityRepository, LockMode } from '@mikro-orm/core';
import { InjectRepository } from '@mikro-orm/nestjs/mikro-orm.common';
import { SqlEntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import {
  CodedBadRequestException,
  CodedConflictException,
  CodedNotFoundException,
} from 'src/libs/error/error.exception.coded';
import { TourVariantEntity } from 'src/tour/tour-variant.entity';
import { CityEntity } from 'src/locations/city.entity';
import {
  toLocationCity,
  toLocationCountry,
  toLocationProvince,
} from 'src/locations/locations.service';
import {
  AdminHotel,
  AdminHotelCity,
  AdminHotelDetail,
  CreateHotelDto,
  HotelAliasDto,
  HotelDuplicatesQueryDto,
  LinkHotelDto,
  ListAdminHotelsQueryDto,
  UpdateHotelDto,
} from './dtos/hotel-admin.dto';
import { HotelAliasEntity } from './hotel-alias.entity';
import {
  HOTEL_DUPLICATE_LIMIT,
  HotelAdminField,
  HotelAliasSource,
  HotelOrigin,
  HotelStatus,
} from './hotel.constants';
import { HotelEntity } from './hotel.entity';
import { normalizeHotelName } from './hotel.util.normalize';

/** Everything an admin hotel response reads. */
const HOTEL_POPULATE = [
  'city',
  'city.country',
  'city.province',
  'proposedBy',
  'linkedTo',
] as const;

/** Plain fields whose DTO key is also their recorded admin-field name. */
const TEXT_FIELDS = ['nameFa', 'nameEn', 'address', 'website'] as const;

/**
 * The platform admin's hotel catalog
 * (docs/engine/tour-variants-and-pricing.md §Shared hotel catalog). A hotel and
 * its alias rows are always saved in one transaction, so search never sees one
 * without the other.
 */
@Injectable()
export class HotelAdminService {
  constructor(
    @InjectRepository(HotelEntity)
    private readonly hotelRepository: EntityRepository<HotelEntity>,
  ) {}

  async list(query: ListAdminHotelsQueryDto) {
    const { page = 0, limit = 20 } = query;
    const conditions: string[] = [];
    const params: unknown[] = [];

    const q = query.q?.trim();
    if (q) {
      conditions.push(
        `h.id IN (SELECT a.hotel_id FROM hotel_aliases a
                   WHERE a.normalized_name LIKE ?)`,
      );
      params.push(contains(normalizeHotelName(q) || q));
    }
    if (query.cityId) {
      conditions.push('h.city_id = ?');
      params.push(query.cityId);
    }
    if (query.status) {
      conditions.push('h.status = ?');
      params.push(query.status);
    }
    if (query.source === HotelOrigin.NAMAD) {
      conditions.push('h.namad_code IS NOT NULL');
    } else if (query.source) {
      conditions.push('h.namad_code IS NULL AND h.origin = ?');
      params.push(query.source);
    }
    if (query.namadCode) {
      conditions.push('h.namad_code = ?');
      params.push(query.namadCode);
    }
    if (query.reviewState) {
      conditions.push('h.namad_code IS NOT NULL');
      conditions.push(
        query.reviewState === 'pending'
          ? PENDING_NAMAD_REVIEW
          : `NOT (${PENDING_NAMAD_REVIEW})`,
      );
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const [{ total }] = await this.em.execute<{ total: number }[]>(
      `SELECT count(*)::int AS total FROM hotels h ${where}`,
      params,
    );
    const rows = await this.em.execute<{ id: number; pending: boolean }[]>(
      `SELECT h.id, CASE WHEN h.namad_code IS NOT NULL THEN ${PENDING_NAMAD_REVIEW}
                       ELSE false END AS pending
          FROM hotels h ${where}
        ORDER BY lower(h.name), h.id LIMIT ? OFFSET ?`,
      [...params, limit, page * limit],
    );
    const hotels = await this.load(rows.map((row) => row.id));

    return {
      items: hotels.map((hotel) => ({
        ...toAdminHotel(hotel),
        reviewState: hotel.namadCode
          ? rows.find(({ id }) => id === hotel.id)?.pending
            ? 'pending'
            : 'reviewed'
          : undefined,
      })),
      meta: { page, limit, total, pageCount: Math.ceil(total / limit) },
    };
  }

  async get(id: number): Promise<AdminHotelDetail> {
    const hotel = await this.hotelRepository.findOne(
      { id },
      { populate: HOTEL_POPULATE, refresh: true },
    );
    if (!hotel) throw hotelNotFound(id);
    const aliases = await this.em.find(
      HotelAliasEntity,
      { hotel: id, source: HotelAliasSource.REVIEWED },
      { orderBy: { id: 'ASC' }, refresh: true },
    );
    return {
      ...toAdminHotel(hotel),
      namadOfficial: hotel.namadOfficial ?? null,
      aliases: aliases.map(({ name, language }) => ({ name, language })),
    };
  }

  /**
   * Hotels that already answer to one of `names`. When editing, the hotel's
   * own current names are left out, so a duplicate the admin already accepted
   * is not raised again by an unrelated edit.
   */
  async duplicates(query: HotelDuplicatesQueryDto): Promise<AdminHotel[]> {
    const ids = await findDuplicateIds(this.em, query.names, query.excludeId);
    return (await this.load(ids)).map(toAdminHotel);
  }

  async create(dto: CreateHotelDto): Promise<AdminHotelDetail> {
    const id = await this.em.transactional(async (tx) => {
      await lockHotelCatalog(tx);
      const city = await findCity(tx, dto.cityId);
      assertLocationPair(dto);
      const aliases = dto.aliases ?? [];
      await assertNoDuplicate(tx, dto, [
        dto.name,
        dto.nameFa,
        dto.nameEn,
        ...aliases.map((alias) => alias.name),
      ]);

      const supplied: HotelAdminField[] = ['name', 'city'];
      for (const field of TEXT_FIELDS) if (dto[field]) supplied.push(field);
      if (dto.stars) supplied.push('stars');
      if (dto.latitude != null) supplied.push('location');

      const hotel = tx.create(HotelEntity, {
        status: HotelStatus.APPROVED,
        origin: HotelOrigin.MANUAL,
        adminFields: supplied,
        city,
        name: dto.name,
        nameFa: dto.nameFa ?? undefined,
        nameEn: dto.nameEn ?? undefined,
        address: dto.address ?? undefined,
        website: dto.website ?? undefined,
        stars: dto.stars ?? undefined,
        latitude: dto.latitude ?? undefined,
        longitude: dto.longitude ?? undefined,
        pinEvidence: dto.latitude != null ? manualPinEvidence() : undefined,
      });
      await tx.persistAndFlush(hotel);
      await syncAliases(tx, hotel, aliases);
      return hotel.id;
    });
    return this.get(id);
  }

  async update(id: number, dto: UpdateHotelDto): Promise<AdminHotelDetail> {
    await this.em.transactional(async (tx) => {
      await lockHotelCatalog(tx);
      const hotel = await tx.findOne(
        HotelEntity,
        { id },
        { lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true },
      );
      if (!hotel) throw hotelNotFound(id);
      assertLocationPair(dto, true);

      const corrected = new Set<HotelAdminField>(hotel.adminFields);
      if (dto.name !== undefined) {
        hotel.name = dto.name;
        corrected.add('name');
      }
      if (dto.cityId !== undefined) {
        hotel.city = await findCity(tx, dto.cityId);
        corrected.add('city');
      }
      for (const field of TEXT_FIELDS) {
        if (dto[field] === undefined) continue;
        hotel[field] = dto[field] ?? null;
        corrected.add(field);
      }
      if (dto.stars !== undefined) {
        hotel.stars = dto.stars ?? null;
        corrected.add('stars');
      }
      if (dto.latitude !== undefined) {
        hotel.latitude = dto.latitude ?? null;
        hotel.longitude = dto.longitude ?? null;
        hotel.pinEvidence = dto.latitude == null ? null : manualPinEvidence();
        corrected.add('location');
      }
      hotel.adminFields = [...corrected];

      const namesChanged =
        dto.name !== undefined ||
        dto.nameFa !== undefined ||
        dto.nameEn !== undefined ||
        dto.aliases !== undefined;
      if (namesChanged) {
        const aliases =
          dto.aliases ??
          (await tx.find(HotelAliasEntity, {
            hotel: id,
            source: HotelAliasSource.REVIEWED,
          }));
        await assertNoDuplicate(
          tx,
          dto,
          [
            hotel.name,
            hotel.nameFa,
            hotel.nameEn,
            ...aliases.map((alias) => alias.name),
          ],
          id,
        );
      }

      await tx.flush();
      if (namesChanged) await syncAliases(tx, hotel, dto.aliases);
    });
    return this.get(id);
  }

  /**
   * Share an agency's proposal with every agency. The admin has checked it is
   * not a hotel the catalog already has; options using it are unchanged.
   */
  async approve(id: number): Promise<AdminHotelDetail> {
    await this.em.transactional(async (tx) => {
      await lockHotelCatalog(tx);
      const hotel = await lockHotel(tx, id);
      assertPending(hotel);
      hotel.status = HotelStatus.APPROVED;
      await tx.flush();
    });
    return this.get(id);
  }

  /**
   * Record that a proposal is a hotel the catalog already has, and move every
   * tour option that selected it onto that survivor. The options keep their
   * saved hotel text, key, id, capacity and order snapshots: only the link
   * changes. The proposal's id stays reserved and resolves to the survivor
   * for the agency that proposed it.
   */
  async link(id: number, dto: LinkHotelDto): Promise<AdminHotelDetail> {
    if (dto.survivorId === id) {
      throw new CodedBadRequestException(
        'hotel.link.self',
        'A hotel cannot be linked to itself',
      );
    }
    await this.em.transactional(async (tx) => {
      await lockHotelCatalog(tx);
      // Lock in id order, so two links between the same pair cannot deadlock.
      const [first, second] = [id, dto.survivorId].sort((a, b) => a - b);
      const locked = new Map([
        [first, await lockHotel(tx, first)],
        [second, await lockHotel(tx, second)],
      ]);
      const hotel = locked.get(id)!;
      const survivor = locked.get(dto.survivorId)!;
      assertPending(hotel);
      if (survivor.status !== HotelStatus.APPROVED) {
        throw new CodedConflictException(
          'hotel.link.survivor_not_approved',
          `Hotel ${survivor.id} is not a shared hotel`,
        );
      }
      hotel.status = HotelStatus.LINKED;
      hotel.linkedTo = survivor;
      await tx.flush();
      await tx.nativeUpdate(
        TourVariantEntity,
        { hotel: id },
        { hotel: survivor.id },
      );
    });
    return this.get(id);
  }

  /** Hotels by id, in the order given, with what their response needs. */
  private async load(ids: number[]): Promise<HotelEntity[]> {
    if (!ids.length) return [];
    const hotels = await this.hotelRepository.find(
      { id: { $in: ids } },
      { populate: HOTEL_POPULATE },
    );
    const byId = new Map(hotels.map((hotel) => [hotel.id, hotel]));
    return ids
      .map((id) => byId.get(id))
      .filter((hotel): hotel is HotelEntity => !!hotel);
  }

  private get em(): SqlEntityManager {
    return this.hotelRepository.getEntityManager() as SqlEntityManager;
  }
}

export async function findDuplicateIds(
  em: SqlEntityManager,
  names: (string | null | undefined)[],
  excludeId?: number,
): Promise<number[]> {
  const normalized = [...new Set(names.map(normalizeHotelName))].filter(
    Boolean,
  );
  if (!normalized.length) return [];
  const placeholders = normalized.map(() => '?').join(', ');
  const exclude = excludeId
    ? `AND a.hotel_id <> ? AND a.normalized_name NOT IN (
         SELECT own.normalized_name FROM hotel_aliases own
          WHERE own.hotel_id = ?)`
    : '';
  // A linked proposal is not a property of its own; its survivor answers.
  const rows = await em.execute<{ id: number }[]>(
    `SELECT DISTINCT a.hotel_id AS id FROM hotel_aliases a
       JOIN hotels h ON h.id = a.hotel_id AND h.status <> ?
      WHERE a.normalized_name IN (${placeholders}) ${exclude}
      ORDER BY a.hotel_id LIMIT ?`,
    [
      HotelStatus.LINKED,
      ...normalized,
      ...(excludeId ? [excludeId, excludeId] : []),
      HOTEL_DUPLICATE_LIMIT,
    ],
  );
  return rows.map((row) => row.id);
}

/** Refuses a name another hotel already has, unless the admin confirmed it. */
async function assertNoDuplicate(
  tx: SqlEntityManager,
  dto: { confirmDistinct?: boolean },
  names: (string | null | undefined)[],
  excludeId?: number,
): Promise<void> {
  if (dto.confirmDistinct) return;
  const ids = await findDuplicateIds(tx, names, excludeId);
  if (ids.length) {
    throw new CodedConflictException(
      'hotel.possible_duplicate',
      `${ids.length} other hotel(s) already use one of these names`,
      { count: ids.length },
    );
  }
}

/** A pin is a pair: both coordinates or neither, and an edit sends both. */
function assertLocationPair(
  dto: { latitude?: number | null; longitude?: number | null },
  partial = false,
): void {
  const latitudeSent = dto.latitude !== undefined;
  if (partial && latitudeSent !== (dto.longitude !== undefined)) {
    throw locationIncomplete();
  }
  if ((dto.latitude == null) !== (dto.longitude == null)) {
    throw locationIncomplete();
  }
}

/**
 * Rewrite the hotel's own name rows, and its reviewed spellings when given.
 * Within one source a spelling is stored once.
 */
export async function syncAliases(
  tx: SqlEntityManager,
  hotel: HotelEntity,
  reviewed?: HotelAliasDto[],
): Promise<void> {
  await replaceAliases(tx, hotel, HotelAliasSource.NAME, [
    { name: hotel.name, language: scriptOf(hotel.name) },
    ...(hotel.nameFa ? [{ name: hotel.nameFa, language: 'fa' as const }] : []),
    ...(hotel.nameEn ? [{ name: hotel.nameEn, language: 'en' as const }] : []),
  ]);
  if (reviewed) {
    await replaceAliases(tx, hotel, HotelAliasSource.REVIEWED, reviewed);
  }
}

async function replaceAliases(
  tx: SqlEntityManager,
  hotel: HotelEntity,
  source: HotelAliasSource,
  aliases: HotelAliasDto[],
): Promise<void> {
  await tx.nativeDelete(HotelAliasEntity, { hotel: hotel.id, source });
  const seen = new Set<string>();
  for (const { name, language } of aliases) {
    const normalizedName = normalizeHotelName(name);
    if (!normalizedName || seen.has(normalizedName)) continue;
    seen.add(normalizedName);
    tx.create(
      HotelAliasEntity,
      { hotel, normalizedName, name, language, source },
      { persist: true },
    );
  }
  await tx.flush();
}

/** The display name may be either script; Persian letters mark it `fa`. */
function scriptOf(name: string): 'fa' | 'en' {
  return /[؀-ۿ]/.test(name) ? 'fa' : 'en';
}

export async function findCity(
  tx: SqlEntityManager,
  id: number,
): Promise<CityEntity> {
  const city = await tx.findOne(CityEntity, { id });
  if (!city) {
    throw new CodedBadRequestException(
      'hotel.city.not_found',
      `City ${id} not found`,
    );
  }
  return city;
}

export function hotelNotFound(id: number) {
  return new CodedNotFoundException('hotel.not_found', `Hotel ${id} not found`);
}

function locationIncomplete() {
  return new CodedBadRequestException(
    'hotel.location.incomplete',
    'Send latitude and longitude together',
  );
}

/** A LIKE pattern in which the reader's own `%` and `_` are literal. */
export function contains(text: string): string {
  return `%${escapeLike(text)}%`;
}

export function startsWith(text: string): string {
  return `${escapeLike(text)}%`;
}

function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, '\\$&');
}

async function lockHotel(tx: SqlEntityManager, id: number) {
  const hotel = await tx.findOne(
    HotelEntity,
    { id },
    { lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true },
  );
  if (!hotel) throw hotelNotFound(id);
  return hotel;
}

/** Approving and linking decide a proposal once; a decided one is refused. */
function assertPending(hotel: HotelEntity): void {
  if (hotel.status !== HotelStatus.PENDING) {
    throw new CodedConflictException(
      'hotel.not_pending',
      `Hotel ${hotel.id} is not awaiting review`,
    );
  }
}

/** The hotel's city, with the names its country and province are shown by. */
export function toHotelCity(city: CityEntity): AdminHotelCity {
  return {
    ...toLocationCity(city),
    country: toLocationCountry(city.country),
    province: city.province ? toLocationProvince(city.province) : undefined,
  };
}

export function toAdminHotel(hotel: HotelEntity): AdminHotel {
  const { city } = hotel;
  return {
    id: hotel.id,
    status: hotel.status,
    origin: hotel.origin,
    name: hotel.name,
    nameFa: hotel.nameFa ?? null,
    nameEn: hotel.nameEn ?? null,
    city: toHotelCity(city),
    address: hotel.address ?? null,
    website: hotel.website ?? null,
    stars: hotel.stars ?? null,
    latitude: hotel.latitude ?? null,
    longitude: hotel.longitude ?? null,
    adminFields: hotel.adminFields,
    namadCode: hotel.namadCode ?? null,
    pinEvidence: hotel.pinEvidence ?? null,
    proposedBy: hotel.proposedBy
      ? { id: hotel.proposedBy.id, name: hotel.proposedBy.name }
      : null,
    linkedTo: hotel.linkedTo
      ? { id: hotel.linkedTo.id, name: hotel.linkedTo.name }
      : null,
    createdAt: hotel.created_at,
    updatedAt: hotel.updated_at,
  };
}

/** Coordinate name/identity checks with the bounded Namad apply transaction. */
export async function lockHotelCatalog(tx: SqlEntityManager) {
  await tx.execute('SELECT pg_advisory_xact_lock(hashtext(?))', [
    'hotel-catalog-write',
  ]);
}

function manualPinEvidence() {
  return {
    source: 'manual',
    precision: 'property',
    reviewState: 'reviewed',
    observedAt: new Date().toISOString(),
  } as const;
}

const PENDING_NAMAD_REVIEW = `COALESCE((
  SELECT item.row->>'category' = 'pending'
  FROM namad_import_runs run
  CROSS JOIN LATERAL jsonb_array_elements(run.rows) AS item(row)
  WHERE run.status IN ('preview', 'applied', 'failed', 'applying')
    AND item.row->>'code' = h.namad_code
  ORDER BY (run.snapshot->>'observedAt')::timestamptz DESC, run.id DESC
  LIMIT 1
), false)`;
