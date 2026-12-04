import { EntityManager, EntityRepository } from '@mikro-orm/core';
import { InjectRepository } from '@mikro-orm/nestjs/mikro-orm.common';
import { SqlEntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { AgencyEntity } from 'src/agency/agency.entity';
import {
  CodedBadRequestException,
  CodedConflictException,
} from 'src/libs/error/error.exception.coded';
import {
  CatalogHotel,
  ProposeHotelDto,
  SearchHotelsQueryDto,
} from './dtos/hotel-catalog.dto';
import {
  contains,
  findCity,
  lockHotelCatalog,
  hotelNotFound,
  startsWith,
  syncAliases,
  toHotelCity,
} from './hotel-admin.service';
import {
  HOTEL_SEARCH_LIMIT,
  HotelAliasSource,
  HotelOrigin,
  HotelStatus,
} from './hotel.constants';
import { HotelAliasEntity } from './hotel-alias.entity';
import { HotelEntity } from './hotel.entity';
import { normalizeHotelName } from './hotel.util.normalize';

/** What one agency may select: shared hotels and its own proposals. */
const VISIBLE_TO_AGENCY = `(h.status = '${HotelStatus.APPROVED}'
  OR (h.status = '${HotelStatus.PENDING}' AND h.proposed_by_id = ?))`;

/**
 * The hotel catalog as an agency uses it while entering a tour
 * (docs/engine/tour-variants-and-pricing.md §Shared hotel catalog).
 *
 * Visibility is one rule, enforced on search, direct read and tour write
 * alike: an approved hotel is everyone's; a pending proposal is its proposer's
 * alone. Another agency's proposal reads as not found, so its id confirms
 * nothing.
 */
@Injectable()
export class HotelCatalogService {
  constructor(
    @InjectRepository(HotelEntity)
    private readonly hotelRepository: EntityRepository<HotelEntity>,
  ) {}

  /**
   * `agencyId` null searches approved hotels only: an admin who has not yet
   * chosen whose tour this is sees what every agency shares.
   */
  async search(
    agencyId: number | null,
    query: SearchHotelsQueryDto,
  ): Promise<CatalogHotel[]> {
    const q = normalizeHotelName(query.q);
    if (!q && !query.cityId) return [];

    const params: unknown[] = [agencyId];
    let sql = `SELECT h.id FROM hotels h WHERE ${VISIBLE_TO_AGENCY}`;
    if (q) {
      sql += ` AND h.id IN (SELECT a.hotel_id FROM hotel_aliases a
                             WHERE a.normalized_name LIKE ?)`;
      params.push(contains(q));
    } else {
      sql += ' AND h.city_id = ?';
      params.push(query.cityId);
    }

    // The destination first, then the closest spelling, then alphabetical.
    sql += ' ORDER BY (h.city_id = ?) DESC';
    params.push(query.cityId ?? 0);
    if (q) {
      sql += `, (SELECT min(CASE WHEN a.normalized_name = ? THEN 0
                                 WHEN a.normalized_name LIKE ? THEN 1
                                 ELSE 2 END)
                   FROM hotel_aliases a WHERE a.hotel_id = h.id)`;
      params.push(q, startsWith(q));
    }
    sql += ', lower(h.name), h.id LIMIT ?';
    params.push(query.limit ?? HOTEL_SEARCH_LIMIT);

    const rows = await this.em.execute<{ id: number }[]>(sql, params);
    const hotels = await this.load(rows.map((row) => row.id));
    return hotels.map(toCatalogHotel);
  }

  async get(agencyId: number, id: number): Promise<CatalogHotel> {
    const [hotel] = await this.resolve(agencyId, [id]);
    if (!hotel) throw hotelNotFound(id);
    return toCatalogHotel((await this.load([hotel.id]))[0]);
  }

  /**
   * The hotels a tour write may link, by the id the agency sent. A proposal an
   * admin has since linked resolves to its survivor, so a form opened before
   * the review still saves. Anything else the agency may not select is
   * refused, without saying whether it exists.
   */
  async resolveSelectable(
    agencyId: number,
    ids: number[],
  ): Promise<Map<number, HotelEntity>> {
    const unique = [...new Set(ids)];
    const resolved = await this.resolve(agencyId, unique);
    const result = new Map<number, HotelEntity>();
    unique.forEach((id, index) => {
      const hotel = resolved[index];
      if (!hotel) {
        throw new CodedBadRequestException(
          'tour.variant.hotel_unavailable',
          `Hotel ${id} cannot be selected`,
          { hotelId: id },
        );
      }
      result.set(id, hotel);
    });
    return result;
  }

  /**
   * The approved and pending hotels in one city that carry one of these
   * normalized names, by name or reviewed alias, keyed by that name. Exact
   * equality only: the crawl links an option only when its text *is* a known
   * spelling (docs/engine/tour-variants-and-pricing.md §Crawl matching).
   */
  async findExactInCity(
    cityId: number,
    normalizedNames: string[],
    em: EntityManager = this.em,
  ): Promise<Map<string, HotelEntity[]>> {
    const result = new Map<string, HotelEntity[]>();
    const names = [...new Set(normalizedNames.filter(Boolean))];
    if (!names.length) return result;
    const aliases = await em.find(
      HotelAliasEntity,
      {
        normalizedName: { $in: names },
        hotel: {
          city: cityId,
          status: { $in: [HotelStatus.APPROVED, HotelStatus.PENDING] },
        },
      },
      { populate: ['hotel'] },
    );
    for (const alias of aliases) {
      const hotels = result.get(alias.normalizedName) ?? [];
      if (!hotels.some(({ id }) => id === alias.hotel.id)) {
        hotels.push(alias.hotel);
      }
      result.set(alias.normalizedName, hotels);
    }
    return result;
  }

  /** Called after the review's source and city have been rechecked. */
  async addCrawledAlias(
    tx: SqlEntityManager,
    cityId: number,
    hotelId: number,
    name: string,
  ) {
    await lockHotelCatalog(tx);
    const hotel = await tx.findOne(HotelEntity, {
      id: hotelId,
      city: cityId,
      status: HotelStatus.APPROVED,
    });
    if (!hotel) throw hotelNotFound(hotelId);

    const normalizedName = normalizeHotelName(name);
    const exact =
      (await this.findExactInCity(cityId, [normalizedName], tx))
        .get(normalizedName)
        ?.filter(({ status }) => status === HotelStatus.APPROVED) ?? [];
    if (exact.some(({ id }) => id !== hotel.id)) {
      throw new CodedConflictException(
        'tour.hotel_match.alias_conflict',
        'Another approved hotel in this city already has that spelling.',
      );
    }
    if (!exact.length) {
      if (
        (await tx.count(HotelAliasEntity, {
          hotel: hotel.id,
          source: HotelAliasSource.REVIEWED,
        })) >= 50
      ) {
        throw new CodedConflictException(
          'tour.hotel_match.alias_limit',
          'This hotel already has the maximum number of reviewed spellings.',
        );
      }
      tx.create(
        HotelAliasEntity,
        {
          hotel,
          name,
          normalizedName,
          language: /[\u0600-\u06ff]/.test(name) ? 'fa' : 'en',
          source: HotelAliasSource.REVIEWED,
        },
        { persist: true },
      );
    }
    return { id: hotel.id, name: hotel.name };
  }

  /**
   * Add a hotel the agency could not find. Selectable by this agency at once;
   * shared only after an admin approves it. A retry — a double tap, a lost
   * response — returns the agency's own pending proposal for the same name in
   * the same city instead of creating a second one.
   */
  async propose(agencyId: number, dto: ProposeHotelDto): Promise<CatalogHotel> {
    const normalizedName = normalizeHotelName(dto.name);
    const id = await this.em.transactional(async (tx) => {
      await lockHotelCatalog(tx);
      // Serialise retries of this one proposal; nothing else waits on it.
      await tx.execute('SELECT pg_advisory_xact_lock(hashtext(?))', [
        `hotel-proposal:${agencyId}:${dto.cityId}:${normalizedName}`,
      ]);
      const city = await findCity(tx, dto.cityId);

      const [existing] = await tx.execute<{ id: number }[]>(
        `SELECT h.id FROM hotels h
           JOIN hotel_aliases a ON a.hotel_id = h.id AND a.source = ?
          WHERE h.status = ? AND h.proposed_by_id = ? AND h.city_id = ?
            AND a.normalized_name = ?
          ORDER BY h.id LIMIT 1`,
        [
          HotelAliasSource.NAME,
          HotelStatus.PENDING,
          agencyId,
          city.id,
          normalizedName,
        ],
      );
      if (existing) return existing.id;

      const hotel = tx.create(HotelEntity, {
        status: HotelStatus.PENDING,
        origin: HotelOrigin.AGENCY,
        proposedBy: tx.getReference(AgencyEntity, agencyId),
        adminFields: [],
        city,
        name: dto.name,
      });
      await tx.persistAndFlush(hotel);
      await syncAliases(tx, hotel);
      return hotel.id;
    });
    return this.get(agencyId, id);
  }

  /**
   * Each id's selectable hotel for this agency, or undefined, in the order
   * given. A linked proposal stands for its survivor to its proposer only.
   */
  private async resolve(
    agencyId: number,
    ids: number[],
  ): Promise<(HotelEntity | undefined)[]> {
    if (!ids.length) return [];
    const hotels = await this.hotelRepository.find(
      { id: { $in: ids } },
      { populate: ['linkedTo'], refresh: true },
    );
    const byId = new Map(hotels.map((hotel) => [hotel.id, hotel]));
    return ids.map((id) => {
      const hotel = byId.get(id);
      if (!hotel) return undefined;
      const ownProposal = hotel.proposedBy?.id === agencyId;
      if (hotel.status === HotelStatus.APPROVED) return hotel;
      if (hotel.status === HotelStatus.PENDING) {
        return ownProposal ? hotel : undefined;
      }
      const survivor = hotel.linkedTo;
      return ownProposal && survivor?.status === HotelStatus.APPROVED
        ? survivor
        : undefined;
    });
  }

  private async load(ids: number[]): Promise<HotelEntity[]> {
    if (!ids.length) return [];
    const hotels = await this.hotelRepository.find(
      { id: { $in: ids } },
      { populate: ['city', 'city.country', 'city.province'] },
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

/** Only called with hotels the agency may see, which are never `linked`. */
export function toCatalogHotel(hotel: HotelEntity): CatalogHotel {
  return {
    id: hotel.id,
    status: hotel.status === HotelStatus.APPROVED ? 'approved' : 'pending',
    name: hotel.name,
    nameFa: hotel.nameFa ?? null,
    nameEn: hotel.nameEn ?? null,
    stars: hotel.stars ?? null,
    city: toHotelCity(hotel.city),
  };
}
