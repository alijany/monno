import { EntityRepository } from '@mikro-orm/core';
import { InjectRepository } from '@mikro-orm/nestjs/mikro-orm.common';
import { Injectable, NotFoundException } from '@nestjs/common';
import { AgencyEntity } from 'src/agency/agency.entity';
import { AgencyChannelType } from 'src/agency/agency.constants';
import { BaseRepositoryService } from 'src/libs/orm/orm.repository.service.base';
import { CityEntity } from 'src/locations/city.entity';
import {
  LocationResolutionStatus,
  LocationResolverService,
} from 'src/locations/locations.resolver.service';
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
} from './tour.constants';
import { TourEntity } from './tour.entity';
import { TourVariantEntity } from './tour-variant.entity';
import {
  computeTourFingerprint,
  computeVariantFingerprint,
} from './tour.fingerprint';
import { applyTourPricing, computeVariantKey } from './tour.variant.helper';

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
      throw new NotFoundException(`Tour ${id} not found`);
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
    if (variants !== undefined) applyTourPricing(mapped, variants);
    await this.applyDestination(mapped, fields);
    this.em.assign(tour, mapped);
    this.applyFingerprint(tour);
    if (variants !== undefined) this.replaceVariants(tour, variants);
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
      throw new NotFoundException(
        `Variant ${variantId} not found on tour ${tourId}`,
      );
    }
    variant.capacityStatus = status;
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
        throw new NotFoundException(
          `City ${fields.destinationCityId} not found`,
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
   * Full-replace a tour's variants (M2.5 manual edit): deletes every
   * existing row and rebuilds from `dtos` (an empty array clears them).
   * Requires `tour.variants` already populated — callers reach this only
   * through `updateTour`, which loads via `getByIdOrThrow`.
   */
  private replaceVariants(tour: TourEntity, dtos: TourVariantDto[]): void {
    for (const existing of tour.variants.getItems()) {
      this.em.remove(existing);
    }
    tour.variants.removeAll();
    this.buildVariants(tour, dtos);
  }

  /** Persist manually-entered variants (M2.5). Rows with no hotel/room
   *  identity are skipped as SKUs (their price already fed the tour range). */
  private buildVariants(tour: TourEntity, dtos?: TourVariantDto[]): void {
    if (!dtos?.length) return;
    dtos.forEach((dto, index) => {
      const variantKey = computeVariantKey(dto.hotelName, dto.roomBasis);
      if (!variantKey) return;
      const variant = this.em.create(TourVariantEntity, {
        tour,
        variantKey,
        hotelName: dto.hotelName,
        hotelStars: dto.hotelStars,
        roomBasis: dto.roomBasis,
        flightType: dto.flightType,
        priceAmount: dto.priceAmount,
        priceCurrency: dto.priceCurrency ?? 'IRT',
        priceBasis: dto.priceBasis ?? TourPriceBasis.UNKNOWN,
        capacityStatus: dto.capacityStatus ?? TourCapacityStatus.UNKNOWN,
        sortOrder: index,
        fingerprint: computeVariantFingerprint({
          destination: tour.destination,
          destinationCity: tour.destinationCity,
          destinationCountry: tour.destinationCountry,
          departureDate: tour.departureDate,
          returnDate: tour.returnDate,
          nights: tour.nights,
          flightType: dto.flightType ?? tour.flightType,
          hotelName: dto.hotelName,
        }),
        sourceSeenAt: new Date(),
      });
      this.em.persist(variant);
    });
  }
}
