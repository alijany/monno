import { EntityRepository, LockMode, QueryOrder, raw } from '@mikro-orm/core';
import { InjectRepository } from '@mikro-orm/nestjs/mikro-orm.common';
import { Injectable } from '@nestjs/common';
import { AgencyEntity } from 'src/agency/agency.entity';
import { AgencyChannelType } from 'src/agency/agency.constants';
import { BaseRepositoryService } from 'src/libs/orm/orm.repository.service.base';
import { CityEntity } from 'src/locations/city.entity';
import {
  LocationResolutionStatus,
  LocationResolverService,
} from 'src/locations/locations.resolver.service';
import {
  CreateMyTourDto,
  isAgencyOwned,
  MyToursSort,
  MyToursQueryDto,
  MyToursView,
  UpdateMyTourDto,
} from './dtos/my-tour.dto';
import {
  CreateTourDto,
  ListToursQueryDto,
  TourVariantDto,
  UpdateTourDto,
} from './dtos/tour.dto';
import {
  TourCapacityStatus,
  TourLocationResolution,
  TourPriceBasis,
  TourSourceStatus,
} from './tour.constants';
import { PartnerOfferEntity } from 'src/partner-offer/partner-offer.entity';
import { heldSeatsByTour } from 'src/tour-order/tour-order.seats';
import { TourEntity } from './tour.entity';
import { TourVariantEntity } from './tour-variant.entity';
import {
  computeTourFingerprint,
  computeVariantFingerprint,
} from './tour.fingerprint';
import { applyTourPricing, computeVariantKey } from './tour.variant.helper';
import { SOURCE_PRESENT_STATUSES, startOfToday } from './tour.visibility';
import {
  CodedConflictException,
  CodedNotFoundException,
} from 'src/libs/error/error.exception.coded';

const DEFAULT_PAGE_SIZE = 50;

const RESOLUTION_BY_STATUS: Record<
  LocationResolutionStatus,
  TourLocationResolution
> = {
  [LocationResolutionStatus.RESOLVED]: TourLocationResolution.RESOLVED,
  [LocationResolutionStatus.AMBIGUOUS]: TourLocationResolution.AMBIGUOUS,
  [LocationResolutionStatus.UNMATCHED]: TourLocationResolution.UNMATCHED,
};

@Injectable()
export class TourService extends BaseRepositoryService<TourEntity> {
  constructor(
    @InjectRepository(TourEntity)
    protected repository: EntityRepository<TourEntity>,
    @InjectRepository(TourVariantEntity)
    private readonly variantRepository: EntityRepository<TourVariantEntity>,
    private readonly locationResolver: LocationResolverService,
  ) {
    super(repository);
  }

  async getByIdOrThrow(id: number): Promise<TourEntity> {
    const tour = await this.repository.findOne(
      { id },
      {
        populate: [
          'agency',
          'variants',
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
    return tour;
  }

  async list(query: ListToursQueryDto) {
    const where: Record<string, unknown> = {};
    if (query.agencyId) where.agency = query.agencyId;
    if (query.capacityStatus) where.capacityStatus = query.capacityStatus;
    if (query.sourceStatus) where.sourceStatus = query.sourceStatus;
    if (query.destination) {
      where.destination = { $ilike: `%${query.destination}%` };
    }
    if (query.destinationCityId)
      where.destinationCity = query.destinationCityId;
    if (query.destinationCountryId) {
      where.destinationCountry = query.destinationCountryId;
    }
    if (query.destinationResolution) {
      where.destinationResolution = query.destinationResolution;
    }
    // The review queue — the two outcomes that produced no place and so need a
    // human (docs/engine/tour-destination-resolution.md §3).
    if (query.needsDestinationReview) {
      where.destinationResolution = {
        $in: [
          TourLocationResolution.AMBIGUOUS,
          TourLocationResolution.UNMATCHED,
        ],
      };
    }
    const [items, total] = await this.repository.findAndCount(where, {
      populate: ['agency', 'variants', 'destinationCity', 'destinationCountry'],
      orderBy: { updated_at: 'DESC' },
      limit: query.limit ?? DEFAULT_PAGE_SIZE,
      offset: query.offset ?? 0,
    });
    return { items, total };
  }

  // --- the agency's own tours (E4-4) ---

  /**
   * "تورهای من": everything under this agency, whatever channel produced it —
   * a crawled tour and a hand-entered one are the same product to the agency,
   * and splitting them into two lists would only make them ask which is which.
   *
   * The operational default is active tours by nearest departure. Unknown
   * dates stay visible after dated departures rather than being inferred into
   * the past; the id tie-breaker keeps rows stable between refreshes.
   */
  async listForAgency(
    agencyId: number,
    query: MyToursQueryDto,
  ): Promise<{ items: TourEntity[]; total: number }> {
    const where: Record<string, unknown> = { agency: agencyId };
    const and: Record<string, unknown>[] = [];

    const q = query.q?.trim();
    if (q) {
      const contains = { $ilike: `%${q}%` };
      and.push({
        $or: [
          { title: contains },
          { destination: contains },
          { origin: contains },
          { hotelName: contains },
          { variants: { hotelName: contains } },
        ],
      });
    }

    if (query.capacityStatus) where.capacityStatus = query.capacityStatus;
    if (query.channel) where.channel = query.channel;

    // Source-present, not strictly active: a tour missing from one complete
    // crawl is still the agency's live inventory while it is being confirmed,
    // and dropping it out of «تورهای من» would read as a deletion they did not
    // make (`tour.visibility.ts`).
    const activeWindow = {
      sourceStatus: { $in: SOURCE_PRESENT_STATUSES },
      $or: [
        { departureDate: null },
        { departureDate: { $gte: startOfToday() } },
      ],
    };

    switch (query.view) {
      case MyToursView.ATTENTION:
        and.push(activeWindow, {
          $or: [
            { departureDate: null, departureDateRaw: null },
            { priceAmount: null },
            {
              [raw(
                (alias) => `coalesce(jsonb_array_length(${alias}.images), 0)`,
              )]: 0,
            },
          ],
        });
        break;
      case MyToursView.AVAILABLE:
        and.push(activeWindow);
        where.capacityStatus = TourCapacityStatus.AVAILABLE;
        break;
      case MyToursView.FILLED:
        and.push(activeWindow);
        where.capacityStatus = TourCapacityStatus.FILLED;
        break;
      case MyToursView.CLOSED:
        and.push({
          $or: [
            { sourceStatus: TourSourceStatus.REMOVED },
            { departureDate: { $lt: startOfToday() } },
          ],
        });
        break;
      case MyToursView.ACTIVE:
        and.push(activeWindow);
        break;
    }

    if (and.length) where.$and = and;

    const orderBy =
      query.sort === MyToursSort.NEWEST
        ? { created_at: QueryOrder.DESC, id: QueryOrder.DESC }
        : query.sort === MyToursSort.UPDATED
        ? { updated_at: QueryOrder.DESC, id: QueryOrder.DESC }
        : {
            departureDate: QueryOrder.ASC_NULLS_LAST,
            created_at: QueryOrder.DESC,
            id: QueryOrder.DESC,
          };

    const [items, total] = await this.repository.findAndCount(where, {
      populate: ['variants', 'destinationCity', 'destinationCountry'],
      orderBy,
      limit: query.limit ?? DEFAULT_PAGE_SIZE,
      offset: query.offset ?? 0,
    });
    return { items, total };
  }

  /**
   * The partner offers of these tours, by tour id (E10-2). Read by entity
   * rather than through the partner-offer module, which itself depends on this
   * one; a tour with no row is simply absent from the map.
   */
  async partnerOffersFor(
    tourIds: number[],
  ): Promise<Map<number, PartnerOfferEntity>> {
    if (!tourIds.length) return new Map();
    const offers = await this.em.find(PartnerOfferEntity, {
      tour: { $in: tourIds },
    });
    return new Map(offers.map((offer) => [offer.tour.id, offer]));
  }

  /**
   * A tour the caller's agency owns. Another agency's id reads as "not found"
   * rather than "forbidden" — the honest answer, and it doesn't confirm the row
   * exists (same rule as the planner's post lookups).
   */
  async getOwnOrThrow(agencyId: number, id: number): Promise<TourEntity> {
    const tour = await this.repository.findOne(
      { id, agency: agencyId },
      { populate: ['variants', 'destinationCity', 'destinationCountry'] },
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
    return tour;
  }

  /** Manual entry by the agency itself (E1-6) — the agency comes from the session. */
  createOwnManual(agencyId: number, dto: CreateMyTourDto): Promise<TourEntity> {
    return this.createManual({ ...dto, agencyId });
  }

  /**
   * A tour the agency may change, not merely read. Anything the crawl owns is
   * refused: a crawled row is re-derived from the agency's site on every run, so
   * accepting a write would show a change that quietly disappears at the next
   * crawl — worse than refusing it (docs/engine/e4-agency-shell.md §2.7).
   *
   * Every agency-side write goes through this, and it runs *before* any side
   * effect (an upload, say), so a refusal never leaves something behind.
   */
  async getOwnEditableOrThrow(
    agencyId: number,
    id: number,
  ): Promise<TourEntity> {
    const tour = await this.getOwnOrThrow(agencyId, id);
    if (!isAgencyOwned(tour)) {
      throw new CodedConflictException(
        'tour.crawled_read_only',
        'This tour was read from your website and is refreshed from the site on every crawl. Update your site to correct it.',
      );
    }
    return tour;
  }

  async updateOwnManual(
    agencyId: number,
    id: number,
    dto: UpdateMyTourDto,
  ): Promise<TourEntity> {
    await this.getOwnEditableOrThrow(agencyId, id);
    return this.updateTour(id, dto);
  }

  /**
   * Append a stored photo. The tour's own array is the order the gallery
   * renders in, so a new image goes last and the first upload stays the cover
   * until it is removed.
   */
  async addImage(tour: TourEntity, url: string): Promise<TourEntity> {
    tour.images = [...(tour.images ?? []), url];
    await this.persistAndFlush(tour);
    return tour;
  }

  /**
   * Drop a photo from the tour. Returns whether it was actually referenced, so
   * the caller only reaches storage for an image this tour really had —
   * repeating a delete must not delete an object a later upload reused.
   */
  async removeImage(
    tour: TourEntity,
    url: string,
  ): Promise<{ tour: TourEntity; removed: boolean }> {
    const remaining = (tour.images ?? []).filter((image) => image !== url);
    const removed = remaining.length !== (tour.images ?? []).length;

    if (removed) {
      tour.images = remaining;
      await this.persistAndFlush(tour);
    }
    return { tour, removed };
  }

  /**
   * The capacity flip — allowed on every tour of theirs, crawled or not.
   * Capacity is the agency's on both kinds; only *content* follows the channel.
   */
  async setOwnCapacity(
    agencyId: number,
    id: number,
    status: TourCapacityStatus,
  ): Promise<TourEntity> {
    await this.getOwnOrThrow(agencyId, id);
    return this.setCapacity(id, status);
  }

  /**
   * The departure's seat count for Veravoy bookings (E10-7), or null for
   * unknown. Taken under the tour row's write lock — the lock every seat hold
   * takes — so a change never interleaves with a hold being granted. Existing
   * holds are never touched: lowering the count below them only leaves zero
   * remaining.
   */
  async setOwnSeatCapacity(
    agencyId: number,
    id: number,
    capacity: number | null,
  ): Promise<void> {
    await this.getOwnOrThrow(agencyId, id);
    await this.em.transactional(async (em) => {
      const tour = await em.findOneOrFail(
        TourEntity,
        { id, agency: agencyId },
        { lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true },
      );
      tour.seatCapacity = capacity;
    });
  }

  /** Seats currently held by orders, by tour id (see `tour-order.seats.ts`). */
  heldSeatsFor(tourIds: number[]): Promise<Map<number, number>> {
    return heldSeatsByTour(this.em, tourIds);
  }

  /** The same, one hotel option deep — and on both kinds for the same reason. */
  async setOwnVariantCapacity(
    agencyId: number,
    tourId: number,
    variantId: number,
    status: TourCapacityStatus,
  ): Promise<TourVariantEntity> {
    await this.getOwnOrThrow(agencyId, tourId);
    return this.setVariantCapacity(tourId, variantId, status);
  }

  /** Manual entry from the panel (E1-6 groundwork). */
  async createManual(dto: CreateTourDto): Promise<TourEntity> {
    const { agencyId, variants, ...fields } = dto;
    const mapped = this.mapDtoFields(fields);
    // Same tour-from-variants pricing rule as the crawl sink (M2.5).
    applyTourPricing(mapped, variants ?? []);
    await this.applyDestination(mapped, fields);
    const tour = this.repository.create({
      agency: this.em.getReference(AgencyEntity, agencyId),
      channel: AgencyChannelType.MANUAL,
      sourceSeenAt: new Date(),
      ...mapped,
    });
    // Manual entry *is* an agency confirmation of the data it submits.
    if (tour.capacityStatus !== TourCapacityStatus.UNKNOWN) {
      tour.capacityConfirmedAt = new Date();
    }
    this.applyFingerprint(tour);
    this.buildVariants(tour, variants);
    await this.persistAndFlush(tour);
    return tour;
  }

  async updateTour(id: number, dto: UpdateTourDto): Promise<TourEntity> {
    const { variants, ...fields } = dto;
    const tour = await this.getByIdOrThrow(id);
    const mapped = this.mapDtoFields(fields);
    // Same tour-from-variants pricing rule as manual create / the crawl sink.
    if (variants !== undefined) {
      // The agency form now has one accommodation model. Switching between no
      // hotel, one hotel and multiple options must clear values derived by the
      // previous model before the new set is applied; otherwise a removed hotel
      // or stale upper price survives invisibly on the parent row.
      tour.hotelName = undefined;
      tour.hotelStars = undefined;
      tour.priceAmount = undefined;
      tour.priceToAmount = undefined;
      applyTourPricing(mapped, variants);
    }
    await this.applyDestination(mapped, fields);
    this.em.assign(tour, mapped);
    this.applyFingerprint(tour);
    if (variants !== undefined) this.syncVariants(tour, variants);
    await this.persistAndFlush(tour);
    return tour;
  }

  /** The one-step "این تور پر شد / تمدید شد" flip (E1-4 groundwork). */
  async setCapacity(
    id: number,
    status: TourCapacityStatus,
  ): Promise<TourEntity> {
    const tour = await this.getByIdOrThrow(id);
    tour.capacityStatus = status;
    tour.capacityConfirmedAt = new Date();
    await this.persistAndFlush(tour);
    return tour;
  }

  /** Per-option availability flip — "این آپشن پر شد / تمدید شد" (M2.5). */
  async setVariantCapacity(
    tourId: number,
    variantId: number,
    status: TourCapacityStatus,
  ): Promise<TourVariantEntity> {
    const variant = await this.variantRepository.findOne({
      id: variantId,
      tour: tourId,
    });
    if (!variant) {
      throw new CodedNotFoundException(
        'tour.variant.not_found',
        `Variant ${variantId} not found on tour ${tourId}`,
        { variantId, tourId },
      );
    }
    variant.capacityStatus = status;
    // From here the crawl stops writing this option's capacity, exactly as at
    // tour level. Before this stamp existed, the flip was reverted on the next
    // run of any recipe that extracts variant capacity.
    variant.capacityConfirmedAt = new Date();
    await this.em.persistAndFlush(variant);
    return variant;
  }

  private mapDtoFields(
    dto: Omit<UpdateTourDto, 'variants'>,
  ): Partial<TourEntity> {
    const { departureDate, returnDate, ...rest } = dto;
    // `destinationCityId` is a DTO-only key — applyDestination turns it into
    // the `destinationCity` relation, so it must not spread onto the entity.
    delete rest.destinationCityId;
    const mapped: Partial<TourEntity> = { ...rest };
    if (departureDate !== undefined) {
      mapped.departureDate = new Date(departureDate);
    }
    if (returnDate !== undefined) {
      mapped.returnDate = new Date(returnDate);
    }
    return mapped;
  }

  /**
   * Attach the structured destination for manual entry
   * (docs/engine/tour-destination-resolution.md §6).
   *
   * An explicitly picked city wins outright — an operator choosing from the
   * list has stated the fact, so there is nothing to infer. Free text still
   * goes through the resolver, with the same never-guess semantics as a crawl.
   */
  private async applyDestination(
    mapped: Partial<TourEntity>,
    fields: Pick<UpdateTourDto, 'destination' | 'destinationCityId'>,
  ): Promise<void> {
    if (fields.destinationCityId !== undefined) {
      const city = await this.em.findOne(CityEntity, {
        id: fields.destinationCityId,
      });
      if (!city) {
        throw new CodedNotFoundException(
          'tour.city.not_found',
          `City ${fields.destinationCityId} not found`,
          { cityId: fields.destinationCityId },
        );
      }
      mapped.destinationCity = city;
      mapped.destinationCountry = city.country;
      mapped.destinationResolution = TourLocationResolution.RESOLVED;
      mapped.destinationResolutionCandidates = undefined;
      return;
    }

    if (fields.destination === undefined) return;

    const resolved = await this.locationResolver.resolve(fields.destination);
    mapped.destinationCity =
      resolved.status === LocationResolutionStatus.RESOLVED
        ? resolved.city
        : undefined;
    mapped.destinationCountry =
      resolved.status === LocationResolutionStatus.RESOLVED
        ? resolved.country
        : undefined;
    mapped.destinationResolution = RESOLUTION_BY_STATUS[resolved.status];
    mapped.destinationResolutionCandidates = resolved.candidates;
  }

  private applyFingerprint(tour: TourEntity): void {
    tour.fingerprint = computeTourFingerprint(tour);
  }

  /**
   * Bring a tour's hotel options in line with `dtos` — the whole set, so a row
   * that isn't listed is deleted and an empty array clears them.
   *
   * **Merged by `variantKey`, not rebuilt.** The obvious implementation deletes
   * every row and recreates it, and that quietly costs three things: the row ids
   * (so a per-option capacity endpoint would 404 after any edit), each option's
   * `capacityStatus`, and its `capacityConfirmedAt`. An agency correcting a
   * price would have wiped every "این آپشن پر شد" they had set. Identity already
   * exists for exactly this — the normalized `(hotelName, roomBasis)` pair,
   * unique per tour — and the sink's `upsertVariants` already merges on it, so
   * this makes the two write paths agree rather than inventing a rule.
   *
   * Capacity is deliberately untouched on an existing row: it belongs to the
   * agency and has its own door (docs/engine/e4-agency-shell.md §2.7).
   *
   * Requires `tour.variants` to be populated — callers reach this only through
   * `updateTour`, which loads via `getByIdOrThrow`.
   */
  private syncVariants(tour: TourEntity, dtos: TourVariantDto[]): void {
    const existing = new Map(
      tour.variants.getItems().map((variant) => [variant.variantKey, variant]),
    );
    const kept = new Set<string>();

    dtos.forEach((dto, index) => {
      // A row with neither hotel nor room is not a SKU; its price has already
      // fed the tour's range through `applyTourPricing`.
      const variantKey = computeVariantKey(dto.hotelName, dto.roomBasis);
      if (!variantKey || kept.has(variantKey)) return;

      const previous = existing.get(variantKey);
      if (previous) {
        this.em.assign(previous, {
          hotelName: dto.hotelName,
          hotelStars: dto.hotelStars,
          roomBasis: dto.roomBasis,
          flightType: dto.flightType,
          priceAmount: dto.priceAmount,
          priceCurrency: dto.priceCurrency ?? previous.priceCurrency,
          priceBasis: dto.priceBasis ?? previous.priceBasis,
          sortOrder: index,
          fingerprint: this.variantFingerprint(tour, dto),
        });
      } else {
        this.createVariant(tour, dto, index);
      }
      kept.add(variantKey);
    });

    for (const [variantKey, variant] of existing) {
      if (!kept.has(variantKey)) this.em.remove(variant);
    }
  }

  /** Persist manually-entered variants (M2.5). Rows with no hotel/room
   *  identity are skipped as SKUs (their price already fed the tour range). */
  private buildVariants(tour: TourEntity, dtos?: TourVariantDto[]): void {
    if (!dtos?.length) return;
    dtos.forEach((dto, index) => {
      if (!computeVariantKey(dto.hotelName, dto.roomBasis)) return;
      this.createVariant(tour, dto, index);
    });
  }

  /**
   * One new hand-entered option. Capacity defaults to the tour's rather than to
   * "unknown": someone has just described this tour and said whether it is
   * available, and its options are part of that description — an option that
   * claimed «نامشخص» beside an available tour would be a gap nobody created.
   * Stating it is a confirmation, so it is stamped like one.
   */
  private createVariant(
    tour: TourEntity,
    dto: TourVariantDto,
    index: number,
  ): void {
    const capacityStatus =
      dto.capacityStatus ?? tour.capacityStatus ?? TourCapacityStatus.UNKNOWN;

    const variant = this.em.create(TourVariantEntity, {
      tour,
      variantKey: computeVariantKey(dto.hotelName, dto.roomBasis),
      hotelName: dto.hotelName,
      hotelStars: dto.hotelStars,
      roomBasis: dto.roomBasis,
      flightType: dto.flightType,
      priceAmount: dto.priceAmount,
      priceCurrency: dto.priceCurrency ?? 'IRT',
      priceBasis: dto.priceBasis ?? TourPriceBasis.UNKNOWN,
      capacityStatus,
      capacityConfirmedAt:
        capacityStatus === TourCapacityStatus.UNKNOWN ? undefined : new Date(),
      sortOrder: index,
      fingerprint: this.variantFingerprint(tour, dto),
      sourceSeenAt: new Date(),
    });
    this.em.persist(variant);
  }

  private variantFingerprint(tour: TourEntity, dto: TourVariantDto): string {
    return computeVariantFingerprint({
      destination: tour.destination,
      destinationCity: tour.destinationCity,
      destinationCountry: tour.destinationCountry,
      departureDate: tour.departureDate,
      returnDate: tour.returnDate,
      nights: tour.nights,
      flightType: dto.flightType ?? tour.flightType,
      hotelName: dto.hotelName,
    });
  }
}
