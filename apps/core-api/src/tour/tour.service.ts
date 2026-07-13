import { EntityRepository } from '@mikro-orm/core';
import { InjectRepository } from '@mikro-orm/nestjs/mikro-orm.common';
import { Injectable, NotFoundException } from '@nestjs/common';
import { AgencyEntity } from 'src/agency/agency.entity';
import { AgencyChannelType } from 'src/agency/agency.constants';
import { BaseRepositoryService } from 'src/libs/orm/orm.repository.service.base';
import {
  CreateTourDto,
  ListToursQueryDto,
  TourVariantDto,
  UpdateTourDto,
} from './dtos/tour.dto';
import { TourCapacityStatus, TourPriceBasis } from './tour.constants';
import { TourEntity } from './tour.entity';
import { TourVariantEntity } from './tour-variant.entity';
import {
  computeTourFingerprint,
  computeVariantFingerprint,
} from './tour.fingerprint';
import { applyTourPricing, computeVariantKey } from './tour.variant.helper';

const DEFAULT_PAGE_SIZE = 50;

@Injectable()
export class TourService extends BaseRepositoryService<TourEntity> {
  constructor(
    @InjectRepository(TourEntity)
    protected repository: EntityRepository<TourEntity>,
  ) {
    super(repository);
  }

  async getByIdOrThrow(id: number): Promise<TourEntity> {
    const tour = await this.repository.findOne(
      { id },
      { populate: ['agency', 'variants'] },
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
    const [items, total] = await this.repository.findAndCount(where, {
      populate: ['agency'],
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
    const tour = await this.getByIdOrThrow(id);
    this.em.assign(tour, this.mapDtoFields(dto));
    this.applyFingerprint(tour);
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

  private mapDtoFields(dto: UpdateTourDto): Partial<TourEntity> {
    const { departureDate, returnDate, ...rest } = dto;
    const mapped: Partial<TourEntity> = { ...rest };
    if (departureDate !== undefined) {
      mapped.departureDate = new Date(departureDate);
    }
    if (returnDate !== undefined) {
      mapped.returnDate = new Date(returnDate);
    }
    return mapped;
  }

  private applyFingerprint(tour: TourEntity): void {
    tour.fingerprint = computeTourFingerprint(tour);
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
