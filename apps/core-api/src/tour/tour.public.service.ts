import { EntityRepository, raw } from '@mikro-orm/core';
import { InjectRepository } from '@mikro-orm/nestjs/mikro-orm.common';
import { Injectable, NotFoundException } from '@nestjs/common';
import { AgencyChannelEntity } from 'src/agency/agency-channel.entity';
import { AgencyChannelType, AgencyStatus } from 'src/agency/agency.constants';
import {
  PublicTour,
  PublicTourPlace,
  PublicTourVariant,
  PublicToursQueryDto,
  PublicToursResponse,
} from './dtos/public-tour.dto';
import { TourCapacityStatus, TourSourceStatus } from './tour.constants';
import { TourEntity } from './tour.entity';
import { TourVariantEntity } from './tour-variant.entity';

const DEFAULT_PAGE_SIZE = 12;

/**
 * Read model behind the public B2C tour listing (E7-1) — the only place tour
 * data leaves the platform unauthenticated.
 *
 * Two responsibilities, both deliberate (docs/engine/e7-public-site.md §2/§4):
 * visibility (who may be listed at all) and projection (which fields a
 * traveler may see). The admin {@link TourService} stays untouched; this is a
 * separate surface precisely so the guarded one can never leak by accident.
 */
@Injectable()
export class TourPublicService {
  constructor(
    @InjectRepository(TourEntity)
    private readonly tourRepository: EntityRepository<TourEntity>,
    @InjectRepository(AgencyChannelEntity)
    private readonly channelRepository: EntityRepository<AgencyChannelEntity>,
  ) {}

  async list(query: PublicToursQueryDto): Promise<PublicToursResponse> {
    const [items, total] = await this.tourRepository.findAndCount(
      this.buildWhere(query),
      {
        populate: [
          'agency',
          'variants',
          'destinationCity',
          'destinationCountry',
        ],
        orderBy: [
          // Sold-out tours stay visible but sink to the bottom (founder,
          // 2026-08-04). Enum values don't sort usefully, hence the CASE.
          // The alias callback is required: variants are joined and carry a
          // `capacity_status` column too, so a bare name is ambiguous.
          {
            [raw(
              (alias) =>
                `case when ${alias}.capacity_status = '${TourCapacityStatus.FILLED}' then 1 else 0 end`,
            )]: 'ASC',
          },
          // Soonest departures first; Postgres sorts NULLs last on ASC, which
          // is what we want — unknown-date tours trail the dated ones.
          { departureDate: 'ASC' },
          { updated_at: 'DESC' },
        ],
        limit: query.limit ?? DEFAULT_PAGE_SIZE,
        offset: query.offset ?? 0,
      },
    );

    const instagramByAgency = await this.instagramHandles(items);
    return {
      items: items.map((tour) =>
        this.toPublicTour(tour, instagramByAgency.get(tour.agency.id)),
      ),
      total,
    };
  }

  /**
   * Detail view. Applies the *same* visibility rules as the list — a departed
   * tour, a removed one, or one whose agency isn't active must 404 publicly
   * rather than stay reachable by id.
   */
  async getOneOrThrow(id: number): Promise<PublicTour> {
    const tour = await this.tourRepository.findOne(
      { ...this.buildWhere({}), id },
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
      throw new NotFoundException(`Tour ${id} not found`);
    }
    const instagramByAgency = await this.instagramHandles([tour]);
    return this.toPublicTour(tour, instagramByAgency.get(tour.agency.id));
  }

  /**
   * Visibility rules, in one place:
   * - the agency is ACTIVE — activation is the deliberate onboarding moment,
   *   and public display is a different use than the ingestion opt-in;
   * - the tour is still present in its source (`active`, not candidate/removed);
   * - the tour hasn't departed. A tour with an *unknown* departure date is not
   *   hidden: unknown is not "past" (Invariant 4 — never infer a missing fact).
   */
  private buildWhere(query: PublicToursQueryDto): Record<string, unknown> {
    const notDeparted = {
      $or: [
        { departureDate: null },
        { departureDate: { $gte: startOfToday() } },
      ],
    };
    const conditions: Record<string, unknown>[] = [notDeparted];

    if (query.departureFrom) {
      conditions.push({
        departureDate: { $gte: new Date(query.departureFrom) },
      });
    }
    if (query.departureTo) {
      conditions.push({ departureDate: { $lte: new Date(query.departureTo) } });
    }

    const where: Record<string, unknown> = {
      sourceStatus: TourSourceStatus.ACTIVE,
      agency: { status: AgencyStatus.ACTIVE },
      $and: conditions,
    };
    if (query.destination) {
      where.destination = { $ilike: `%${query.destination}%` };
    }
    if (query.destinationCityId)
      where.destinationCity = query.destinationCityId;
    if (query.destinationCountryId) {
      where.destinationCountry = query.destinationCountryId;
    }
    return where;
  }

  /**
   * Instagram handles for the listed agencies, keyed by agency id. Agencies
   * expose their handle through an `instagram` channel; `AgencyEntity` has no
   * channel collection, so this is a second read rather than a populate.
   */
  private async instagramHandles(
    tours: TourEntity[],
  ): Promise<Map<number, string>> {
    const agencyIds = [...new Set(tours.map((tour) => tour.agency.id))];
    if (!agencyIds.length) return new Map();

    const channels = await this.channelRepository.find({
      agency: { $in: agencyIds },
      type: AgencyChannelType.INSTAGRAM,
    });
    return new Map(
      channels.map((channel) => [channel.agency.id, channel.address]),
    );
  }

  private toPublicTour(tour: TourEntity, instagram?: string): PublicTour {
    return {
      id: tour.id,
      title: tour.title,
      destination: tour.destination,
      origin: tour.origin,
      place: toPublicPlace(tour),
      nights: tour.nights,
      hotelName: tour.hotelName,
      hotelStars: tour.hotelStars,
      flightType: tour.flightType,
      services: tour.services,
      images: tour.images,

      departureDate: tour.departureDate?.toISOString(),
      returnDate: tour.returnDate?.toISOString(),
      departureDateRaw: tour.departureDateRaw,
      returnDateRaw: tour.returnDateRaw,

      priceAmount: tour.priceAmount,
      priceToAmount: tour.priceToAmount,
      priceCurrency: tour.priceCurrency,
      priceBasis: tour.priceBasis,

      capacityStatus: tour.capacityStatus,
      capacityConfirmedAt: tour.capacityConfirmedAt?.toISOString(),

      variants: tour.variants
        .getItems()
        .filter((variant) => variant.sourceStatus === TourSourceStatus.ACTIVE)
        .map(toPublicVariant),

      agency: {
        name: tour.agency.name,
        phone: tour.agency.phone,
        instagram,
      },
    };
  }
}

/**
 * The resolved destination, or undefined when it never resolved — an
 * unresolved tour falls back to its raw `destination` text in the UI rather
 * than showing a guessed place.
 */
function toPublicPlace(tour: TourEntity): PublicTourPlace | undefined {
  if (tour.destinationCity) {
    return {
      cityId: tour.destinationCity.id,
      countryId: tour.destinationCountry?.id,
      nameEn: tour.destinationCity.nameEn,
      nameFa: tour.destinationCity.nameFa,
    };
  }
  if (tour.destinationCountry) {
    return {
      countryId: tour.destinationCountry.id,
      nameEn: tour.destinationCountry.nameEn,
      nameFa: tour.destinationCountry.nameFa,
    };
  }
  return undefined;
}

function toPublicVariant(variant: TourVariantEntity): PublicTourVariant {
  return {
    id: variant.id,
    hotelName: variant.hotelName,
    hotelStars: variant.hotelStars,
    roomBasis: variant.roomBasis,
    flightType: variant.flightType,
    priceAmount: variant.priceAmount,
    priceCurrency: variant.priceCurrency,
    priceBasis: variant.priceBasis,
    capacityStatus: variant.capacityStatus,
  };
}

/** Midnight today — a tour departing later today is still bookable. */
function startOfToday(): Date {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return today;
}
