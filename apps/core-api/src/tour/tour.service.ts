import { EntityRepository, LockMode, QueryOrder, raw } from '@mikro-orm/core';
import { InjectRepository } from '@mikro-orm/nestjs/mikro-orm.common';
import { Injectable } from '@nestjs/common';
import { AgencyEntity } from 'src/agency/agency.entity';
import { AgencyChannelType } from 'src/agency/agency.constants';
import { BaseRepositoryService } from 'src/libs/orm/orm.repository.service.base';
import { ExchangeRateService } from 'src/exchange-rate/exchange-rate.service';
import { HotelCatalogService } from 'src/hotel/hotel-catalog.service';
import { HotelEntity } from 'src/hotel/hotel.entity';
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
  MyTourDepartureDto,
  MyTourVariantDto,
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
import {
  HeldSeats,
  heldSeatsByDeparture,
  heldSeatsByTour,
} from 'src/tour-order/tour-order.seats';
import { TourOrderEntity } from 'src/tour-order/tour-order.entity';
import { TourDepartureEntity } from './tour-departure.entity';
import { nextDepartureDates } from './tour.departure';
import { TourEntity } from './tour.entity';
import { TourVariantEntity } from './tour-variant.entity';
import {
  computeTourFingerprint,
  computeVariantFingerprint,
  normalizePart,
} from './tour.fingerprint';
import {
  applyTourPricing,
  computeVariantKey,
  VariantPricingInput,
} from './tour.variant.helper';
import {
  departedWhere,
  notDepartedWhere,
  SOURCE_PRESENT_STATUSES,
  startOfToday,
} from './tour.visibility';
import {
  CodedBadRequestException,
  CodedConflictException,
  CodedNotFoundException,
} from 'src/libs/error/error.exception.coded';

const DEFAULT_PAGE_SIZE = 50;

/**
 * One option to save. `hotel` is the catalog hotel selected for it, already
 * checked against the tour's agency (see `withHotels`), or null for an option
 * without one. The admin and agency forms reach it the same way.
 */
type VariantInput = Omit<TourVariantDto, 'hotelId'> & {
  hotel: HotelEntity | null;
};

/** An option the save keeps or creates, with the identity it is stored under. */
interface PlannedVariant {
  input: VariantInput;
  sortOrder: number;
  /** The row it updates in place; absent for a new option. */
  existing?: TourVariantEntity;
  variantKey: string;
  hotelName?: string;
  hotel: HotelEntity | null;
}

interface VariantPlan {
  options: PlannedVariant[];
  /** Every submitted row, as tour pricing reads it. */
  pricing: VariantPricingInput[];
}

/** Everything the agency's projection of a tour reads. */
const VARIANT_HOTEL_POPULATE = [
  'variants.hotel',
  'variants.hotel.city',
  'variants.hotel.city.country',
  'variants.hotel.city.province',
] as const;

const MY_TOUR_POPULATE = [
  // The projection reads the agency's default price basis.
  'agency',
  'variants',
  'departures',
  ...VARIANT_HOTEL_POPULATE,
  'destinationCity',
  'destinationCountry',
  'originCity',
] as const;

/** The admin surface: the same tour, plus its agency. */
const ADMIN_TOUR_POPULATE = [
  'agency',
  'variants',
  'departures',
  ...VARIANT_HOTEL_POPULATE,
  'destinationCity',
  'destinationCountry',
  'originCity',
] as const;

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
    private readonly hotelCatalog: HotelCatalogService,
    private readonly exchangeRates: ExchangeRateService,
  ) {
    super(repository);
  }

  async getByIdOrThrow(id: number): Promise<TourEntity> {
    const tour = await this.repository.findOne(
      { id },
      { populate: ADMIN_TOUR_POPULATE },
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
      populate: ADMIN_TOUR_POPULATE,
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
      ...notDepartedWhere(),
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
          $or: [{ sourceStatus: TourSourceStatus.REMOVED }, departedWhere()],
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
      populate: MY_TOUR_POPULATE,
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
      { populate: MY_TOUR_POPULATE },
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
  async createOwnManual(
    agencyId: number,
    dto: CreateMyTourDto,
  ): Promise<TourEntity> {
    const variants = await this.withHotels(
      agencyId,
      withTourCurrency(dto, dto.variants),
    );
    return this.createManual({ ...dto, agencyId, variants });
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
    const tour = await this.getOwnEditableOrThrow(agencyId, id);
    const variants = await this.withHotels(
      agencyId,
      withTourCurrency(
        {
          priceCurrency: dto.priceCurrency ?? tour.priceCurrency,
          priceAddOnAmount:
            dto.priceAddOnAmount !== undefined
              ? dto.priceAddOnAmount
              : tour.priceAddOnAmount,
          priceAddOnCurrency:
            dto.priceAddOnCurrency !== undefined
              ? dto.priceAddOnCurrency
              : tour.priceAddOnCurrency,
        },
        dto.variants,
      ),
    );
    return this.updateTour(id, { ...dto, variants });
  }

  /**
   * Manual entry by a platform admin for an agency. Hotels are checked
   * against what that agency may select, so an admin never attaches another
   * agency's unreviewed proposal to this tour.
   */
  async createAdminManual(dto: CreateTourDto): Promise<TourEntity> {
    const variants = await this.withHotels(dto.agencyId, dto.variants);
    return this.createManual({ ...dto, variants });
  }

  /** An admin edit, with hotels checked against the tour's own agency. */
  async updateAdminTour(id: number, dto: UpdateTourDto): Promise<TourEntity> {
    const tour = await this.getByIdOrThrow(id);
    const variants = await this.withHotels(tour.agency.id, dto.variants);
    return this.updateTour(id, { ...dto, variants });
  }

  /**
   * Each option with the catalog hotel it selects, checked against what the
   * tour's agency may select (approved, or its own proposal) — one rule for
   * the agency's form and the admin's. An option without `hotelId` is an
   * option without a catalog hotel.
   */
  private async withHotels(
    agencyId: number,
    variants?: (TourVariantDto | (MyTourVariantDto & AddOnFields))[],
  ): Promise<VariantInput[] | undefined> {
    for (const variant of variants ?? []) assertAddOn(variant);
    if (!variants) return undefined;
    const hotels = await this.hotelCatalog.resolveSelectable(
      agencyId,
      variants
        .map((variant) => variant.hotelId)
        .filter((id): id is number => id !== undefined),
    );
    return variants.map(({ hotelId, ...variant }) => {
      const hotel = hotelId !== undefined ? hotels.get(hotelId)! : null;
      return {
        ...variant,
        hotel,
        hotelStars: variant.hotelStars ?? hotel?.stars ?? undefined,
      };
    });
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
   * A departure's seat count for Monno bookings (E10-7), or, without
   * `departureId`, the count of a tour that has no departures; null is
   * unknown. Taken under the tour row's write lock — the lock every seat hold
   * takes — so a change never interleaves with a hold being granted. Existing
   * holds are never touched: lowering the count below them only leaves zero
   * remaining.
   */
  async setOwnSeatCapacity(
    agencyId: number,
    id: number,
    capacity: number | null,
    departureId?: number,
  ): Promise<void> {
    await this.getOwnOrThrow(agencyId, id);
    await this.em.transactional(async (em) => {
      const tour = await em.findOneOrFail(
        TourEntity,
        { id, agency: agencyId },
        { lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true },
      );
      if (departureId == null) {
        tour.seatCapacity = capacity;
        return;
      }
      const departure = await em.findOne(
        TourDepartureEntity,
        { id: departureId, tour: id },
        { refresh: true },
      );
      if (!departure) {
        throw new CodedNotFoundException(
          'tour.departure.not_found',
          `Departure ${departureId} not found on tour ${id}`,
          { departureId },
        );
      }
      departure.seatCapacity = capacity;
    });
  }

  /** Seats currently held by orders (see `tour-order.seats.ts`). */
  async heldSeatsFor(tours: TourEntity[]): Promise<HeldSeats> {
    const [byTour, byDeparture] = await Promise.all([
      heldSeatsByTour(
        this.em,
        tours.map((tour) => tour.id),
      ),
      heldSeatsByDeparture(
        this.em,
        tours.flatMap((tour) =>
          tour.departures.getItems().map((departure) => departure.id),
        ),
      ),
    ]);
    return { byTour, byDeparture };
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

  /** Manual entry; callers resolve hotels first (`withHotels`). */
  private async createManual(
    dto: Omit<CreateTourDto, 'variants'> & {
      variants?: VariantInput[];
      departures?: MyTourDepartureDto[];
    },
  ): Promise<TourEntity> {
    const { agencyId, variants, departures, ...fields } = dto;
    assertAddOn(fields);
    const mapped = this.mapDtoFields(fields);
    const plan = planVariants([], variants ?? []);
    // Same tour-from-variants pricing rule as the crawl sink (M2.5).
    applyTourPricing(
      mapped,
      plan.pricing,
      await this.exchangeRates.currentRates(),
    );
    await this.applyLocations(mapped, fields);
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
    if (departures !== undefined) await this.applyDepartures(tour, departures);
    this.applyFingerprint(tour);
    this.applyVariantPlan(tour, plan, []);
    await this.persistAndFlush(tour);
    return tour;
  }

  private async updateTour(
    id: number,
    dto: Omit<UpdateTourDto, 'variants'> & {
      variants?: VariantInput[];
      departures?: MyTourDepartureDto[];
    },
  ): Promise<TourEntity> {
    const { variants, departures, ...fields } = dto;
    assertAddOn(fields);
    const tour = await this.getByIdOrThrow(id);
    const existing = tour.variants.getItems();
    const mapped = this.mapDtoFields(fields);
    let plan: VariantPlan | undefined;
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
      tour.priceAddOnAmount = null;
      tour.priceAddOnCurrency = null;
      tour.priceToAddOnAmount = null;
      plan = planVariants(existing, variants);
      applyTourPricing(
        mapped,
        plan.pricing,
        await this.exchangeRates.currentRates(),
      );
    }
    await this.applyLocations(mapped, fields);
    this.em.assign(tour, mapped);
    if (departures !== undefined) await this.applyDepartures(tour, departures);
    this.applyFingerprint(tour);
    if (plan) this.applyVariantPlan(tour, plan, existing);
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
    // `destinationCityId`/`originCityId` are DTO-only keys — applyLocations
    // turns them into relations, so they must not spread onto the entity.
    delete rest.destinationCityId;
    delete rest.originCityId;
    const mapped: Partial<TourEntity> = { ...rest };
    if (rest.priceAddOnAmount === null || rest.priceAddOnCurrency === null) {
      mapped.priceAddOnAmount = null;
      mapped.priceAddOnCurrency = null;
    }
    // A hand-entered range states one add-on for both ends.
    if (
      rest.priceAddOnAmount !== undefined ||
      rest.priceToAmount !== undefined
    ) {
      mapped.priceToAddOnAmount =
        rest.priceToAmount != null ? mapped.priceAddOnAmount ?? null : null;
    }
    if (departureDate !== undefined) {
      mapped.departureDate = new Date(departureDate);
    }
    if (returnDate !== undefined) {
      mapped.returnDate = new Date(returnDate);
    }
    return mapped;
  }

  /**
   * Attach the structured destination and origin for manual entry
   * (docs/engine/tour-destination-resolution.md §6).
   *
   * An explicitly picked city wins outright — an operator choosing from the
   * list has stated the fact, so there is nothing to infer. Free text still
   * goes through the resolver, with the same never-guess semantics as a crawl.
   */
  private async applyLocations(
    mapped: Partial<TourEntity>,
    fields: Pick<
      UpdateTourDto,
      'destination' | 'destinationCityId' | 'origin' | 'originCityId'
    >,
  ): Promise<void> {
    await this.applyDestination(mapped, fields);
    await this.applyOrigin(mapped, fields);
  }

  private async applyDestination(
    mapped: Partial<TourEntity>,
    fields: Pick<UpdateTourDto, 'destination' | 'destinationCityId'>,
  ): Promise<void> {
    if (fields.destinationCityId !== undefined) {
      const city = await this.findCityOrThrow(fields.destinationCityId);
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

  /** The origin keeps only a city, set on an exact match — as the crawl does. */
  private async applyOrigin(
    mapped: Partial<TourEntity>,
    fields: Pick<UpdateTourDto, 'origin' | 'originCityId'>,
  ): Promise<void> {
    if (fields.originCityId !== undefined) {
      mapped.originCity = await this.findCityOrThrow(fields.originCityId);
      return;
    }

    if (fields.origin === undefined) return;

    const resolved = await this.locationResolver.resolve(fields.origin);
    mapped.originCity =
      resolved.status === LocationResolutionStatus.RESOLVED
        ? resolved.city
        : undefined;
  }

  private async findCityOrThrow(id: number): Promise<CityEntity> {
    const city = await this.em.findOne(CityEntity, { id });
    if (!city) {
      throw new CodedNotFoundException(
        'tour.city.not_found',
        `City ${id} not found`,
        { cityId: id },
      );
    }
    return city;
  }

  /**
   * Write the agency's dates as departure rows, merged by day the way the crawl
   * merges a page's date list (`TourSink.mergeDepartures`): a date that is
   * still there keeps its row — and with it the seats set on it and the
   * bookings counted against it — and a new date gets one. The tour's own
   * dates then follow the rows, exactly as on a crawled multi-date tour.
   *
   * A dropped upcoming date is deleted, unless an order points at it: then it
   * is only marked removed, so the order keeps its departure. Past rows are
   * history the form never shows, so they are left as they are.
   */
  private async applyDepartures(
    tour: TourEntity,
    inputs: MyTourDepartureDto[],
  ): Promise<void> {
    const wanted = new Map<
      number,
      { departureDate: Date; returnDate?: Date }
    >();
    for (const input of inputs) {
      const departureDate = new Date(input.departureDate);
      const returnDate = input.returnDate
        ? new Date(input.returnDate)
        : undefined;
      if (returnDate && returnDate < departureDate) {
        throw new CodedBadRequestException(
          'tour.departure.return_before_departure',
          'A return date cannot be before its departure date.',
        );
      }
      wanted.set(departureDate.getTime(), { departureDate, returnDate });
    }

    const unseen = new Map(
      tour.departures
        .getItems()
        .map((row) => [row.departureDate.getTime(), row] as const),
    );
    for (const [day, departure] of wanted) {
      const row = unseen.get(day);
      if (row) {
        unseen.delete(day);
        row.returnDate = departure.returnDate;
        row.sourceStatus = TourSourceStatus.ACTIVE;
        continue;
      }
      tour.departures.add(
        this.em.create(TourDepartureEntity, { tour, ...departure }),
      );
    }

    const today = startOfToday();
    const dropped = [...unseen.values()].filter(
      (row) =>
        row.departureDate >= today &&
        row.sourceStatus === TourSourceStatus.ACTIVE,
    );
    if (dropped.length) {
      const booked = new Set(
        (
          await this.em.find(
            TourOrderEntity,
            { departure: { $in: dropped.map((row) => row.id) } },
            { fields: ['departure'] },
          )
        ).map((order) => order.departure?.id),
      );
      for (const row of dropped) {
        if (booked.has(row.id)) {
          row.sourceStatus = TourSourceStatus.REMOVED;
        } else {
          tour.departures.remove(row);
          this.em.remove(row);
        }
      }
    }

    const dates = nextDepartureDates(
      tour.departures
        .getItems()
        .filter((row) => row.sourceStatus === TourSourceStatus.ACTIVE),
    );
    tour.departureDate = dates?.departureDate;
    tour.returnDate = dates?.returnDate;
    tour.departureDateRaw = undefined;
    tour.returnDateRaw = undefined;
  }

  private applyFingerprint(tour: TourEntity): void {
    tour.fingerprint = computeTourFingerprint(tour);
  }

  /**
   * Write a planned set of hotel options — the whole set, so a row that isn't
   * kept is deleted and an empty plan clears them.
   *
   * **Merged, not rebuilt** (see {@link planVariants}). The obvious
   * implementation deletes every row and recreates it, and that quietly costs
   * the row ids (so a per-option capacity endpoint or an order would point at
   * nothing after any edit), each option's `capacityStatus` and its
   * `capacityConfirmedAt`. An agency correcting a price would have wiped
   * every "این آپشن پر شد" they had set.
   *
   * Capacity is deliberately untouched on an existing row: it belongs to the
   * agency and has its own door (docs/engine/e4-agency-shell.md §2.7).
   */
  private applyVariantPlan(
    tour: TourEntity,
    plan: VariantPlan,
    existing: TourVariantEntity[],
  ): void {
    const kept = new Set<TourVariantEntity>();
    for (const option of plan.options) {
      const { input, existing: previous } = option;
      if (!previous) {
        this.createVariant(tour, option);
        continue;
      }
      kept.add(previous);
      this.em.assign(previous, {
        hotelName: option.hotelName,
        hotel: option.hotel,
        hotelStars: input.hotelStars,
        roomBasis: input.roomBasis,
        flightType: input.flightType,
        priceAmount: input.priceAmount,
        priceCurrency: input.priceCurrency ?? previous.priceCurrency,
        // The option set is a complete statement: no add-on sent, none kept.
        priceAddOnAmount: input.priceAddOnAmount ?? null,
        priceAddOnCurrency:
          input.priceAddOnAmount != null
            ? input.priceAddOnCurrency ?? null
            : null,
        priceBasis: input.priceBasis ?? previous.priceBasis,
        sortOrder: option.sortOrder,
        fingerprint: this.variantFingerprint(tour, option),
      });
    }

    for (const variant of existing) {
      if (!kept.has(variant)) this.em.remove(variant);
    }
  }

  /**
   * One new hand-entered option. Capacity defaults to the tour's rather than to
   * "unknown": someone has just described this tour and said whether it is
   * available, and its options are part of that description — an option that
   * claimed «نامشخص» beside an available tour would be a gap nobody created.
   * Stating it is a confirmation, so it is stamped like one.
   */
  private createVariant(tour: TourEntity, option: PlannedVariant): void {
    const { input } = option;
    const capacityStatus =
      input.capacityStatus ?? tour.capacityStatus ?? TourCapacityStatus.UNKNOWN;

    const variant = this.em.create(TourVariantEntity, {
      tour,
      variantKey: option.variantKey,
      hotelName: option.hotelName,
      hotel: option.hotel,
      hotelStars: input.hotelStars,
      roomBasis: input.roomBasis,
      flightType: input.flightType,
      priceAmount: input.priceAmount,
      priceCurrency: input.priceCurrency ?? 'IRT',
      priceAddOnAmount: input.priceAddOnAmount ?? null,
      priceAddOnCurrency:
        input.priceAddOnAmount != null
          ? input.priceAddOnCurrency ?? null
          : null,
      priceBasis: input.priceBasis ?? TourPriceBasis.UNKNOWN,
      capacityStatus,
      capacityConfirmedAt:
        capacityStatus === TourCapacityStatus.UNKNOWN ? undefined : new Date(),
      sortOrder: option.sortOrder,
      fingerprint: this.variantFingerprint(tour, option),
      sourceSeenAt: new Date(),
    });
    this.em.persist(variant);
  }

  private variantFingerprint(tour: TourEntity, option: PlannedVariant): string {
    return computeVariantFingerprint({
      destination: tour.destination,
      destinationCity: tour.destinationCity,
      destinationCountry: tour.destinationCountry,
      departureDate: tour.departureDate,
      returnDate: tour.returnDate,
      nights: tour.nights,
      flightType: option.input.flightType ?? tour.flightType,
      hotelName: option.hotelName,
    });
  }
}

/** The add-on fields a tour or option carries on manual entry. */
interface AddOnFields {
  priceCurrency?: string;
  priceAddOnAmount?: number | null;
  priceAddOnCurrency?: string | null;
}

/**
 * An add-on is a second amount in another currency
 * (docs/engine/tour-variants-and-pricing.md §9): it needs both its amount and
 * its currency, and a second amount in the main currency is just a bigger
 * price, so it is refused rather than stored as two parts.
 */
function assertAddOn(fields: AddOnFields): void {
  const hasAmount = fields.priceAddOnAmount != null;
  const hasCurrency = fields.priceAddOnCurrency != null;
  if (hasAmount !== hasCurrency) {
    throw new CodedBadRequestException(
      'tour.price_add_on_incomplete',
      'An add-on price needs both its amount and its currency.',
    );
  }
  if (
    hasCurrency &&
    fields.priceAddOnCurrency === (fields.priceCurrency ?? 'IRT')
  ) {
    throw new CodedBadRequestException(
      'tour.price_add_on_same_currency',
      'An add-on price must be in a different currency from the main price.',
    );
  }
}

/**
 * The agency form states one currency and one add-on for the whole tour, so
 * every option it sends is in them (my-tour.dto.ts, `MyTourVariantDto`).
 */
function withTourCurrency(
  tour: AddOnFields,
  variants: MyTourVariantDto[] | undefined,
): (MyTourVariantDto & AddOnFields)[] | undefined {
  return variants?.map((variant) => ({
    ...variant,
    priceCurrency: tour.priceCurrency,
    priceAddOnAmount:
      variant.priceAmount != null ? tour.priceAddOnAmount : null,
    priceAddOnCurrency:
      variant.priceAmount != null ? tour.priceAddOnCurrency : null,
  }));
}

/**
 * Decide which existing option each submitted row is, before anything is
 * written (docs/engine/tour-variants-and-pricing.md §Shared hotel catalog).
 *
 * 1. A row selecting a catalog hotel is first matched to the option already
 *    offering that hotel with the same room basis. That match outlives the
 *    option's text: after an admin links a proposal to a differently spelled
 *    hotel, the option is still found, and keeps its saved text, key and id.
 * 2. Otherwise a row is matched by its text key — the normalized
 *    `(hotelName, roomBasis)` pair, unique per tour — as it always was. A
 *    hotel selection keys on the catalog's display name, so attaching a hotel
 *    to an option of the same name keeps that option. Two different catalog
 *    hotels never merge.
 * 3. A row matching nothing is a new option. If its key is taken by another
 *    hotel of the same name, the hotel id is appended so both can exist; a
 *    row repeating an option already in the set is dropped, as before.
 *
 * A row with neither hotel nor room is not a SKU; its price still feeds the
 * tour's range through `pricing`.
 */
function planVariants(
  existing: TourVariantEntity[],
  inputs: VariantInput[],
): VariantPlan {
  const claimed = new Set<TourVariantEntity>();
  const planned: (PlannedVariant | undefined)[] = [];
  const keep = (
    index: number,
    variant: TourVariantEntity,
    hotelName: string | undefined,
  ) => {
    const input = inputs[index];
    claimed.add(variant);
    planned[index] = {
      input,
      sortOrder: index,
      existing: variant,
      variantKey: variant.variantKey,
      hotelName,
      hotel: input.hotel,
    };
  };

  inputs.forEach((input, index) => {
    if (!input.hotel) return;
    const room = normalizePart(input.roomBasis);
    const match = existing.find(
      (variant) =>
        !claimed.has(variant) &&
        variant.hotel?.id === input.hotel!.id &&
        normalizePart(variant.roomBasis) === room,
    );
    if (match) keep(index, match, match.hotelName);
  });

  const taken = new Set(
    planned.filter((option) => option).map((option) => option!.variantKey),
  );
  const stored = new Set(existing.map((variant) => variant.variantKey));

  inputs.forEach((input, index) => {
    if (planned[index]) return;
    const hotelName = input.hotel ? input.hotel.name : input.hotelName;
    const key = computeVariantKey(hotelName, input.roomBasis);
    if (!key) return;

    const match = existing.find(
      (variant) =>
        !claimed.has(variant) &&
        variant.variantKey === key &&
        (!input.hotel || !variant.hotel || variant.hotel.id === input.hotel.id),
    );
    if (match) {
      // Text rows correct their own text; a catalog selection keeps it.
      keep(index, match, input.hotel ? match.hotelName : input.hotelName);
      taken.add(key);
      return;
    }

    let variantKey = key;
    if (input.hotel && (taken.has(key) || stored.has(key))) {
      variantKey = `${key}#${input.hotel.id}`;
    }
    if (taken.has(variantKey) || stored.has(variantKey)) return;
    taken.add(variantKey);
    planned[index] = {
      input,
      sortOrder: index,
      variantKey,
      hotelName,
      hotel: input.hotel,
    };
  });

  return {
    options: planned.filter((option): option is PlannedVariant => !!option),
    pricing: inputs.map((input, index) => ({
      hotelName: planned[index]?.hotelName ?? input.hotelName,
      hotelStars: input.hotelStars,
      roomBasis: input.roomBasis,
      priceAmount: input.priceAmount,
      // As the row will be stored (applyVariantPlan), so the range's unit is too.
      priceCurrency:
        input.priceCurrency ?? planned[index]?.existing?.priceCurrency ?? 'IRT',
      priceAddOnAmount: input.priceAddOnAmount ?? null,
      priceAddOnCurrency: input.priceAddOnCurrency ?? null,
    })),
  };
}
