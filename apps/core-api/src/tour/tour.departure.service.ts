import { CreateRequestContext, MikroORM } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { TourSourceStatus } from './tour.constants';
import { TourEntity } from './tour.entity';
import { nextDepartureDates } from './tour.departure';
import {
  computeTourFingerprint,
  computeVariantFingerprint,
} from './tour.fingerprint';
import { startOfToday } from './tour.visibility';

/**
 * Moves each multi-date tour on to its next departure once the stored one has
 * passed. A crawl does the same, but a tour must not wait for its source to be
 * read again to stop advertising yesterday.
 */
@Injectable()
export class TourDepartureService implements OnApplicationBootstrap {
  private readonly logger = new Logger(TourDepartureService.name);

  constructor(
    // Required by @CreateRequestContext: bootstrap and cron run outside HTTP.
    private readonly orm: MikroORM,
    private readonly em: EntityManager,
  ) {}

  /** Covers a midnight the process was not running for. */
  async onApplicationBootstrap(): Promise<void> {
    await this.advanceNextDepartures();
  }

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  @CreateRequestContext()
  async advanceNextDepartures(): Promise<void> {
    const today = startOfToday();
    const tours = await this.em.find(
      TourEntity,
      {
        departureDate: { $lt: today },
        departures: {
          $some: {
            sourceStatus: TourSourceStatus.ACTIVE,
            departureDate: { $gte: today },
          },
        },
      },
      {
        populate: [
          'departures',
          'variants',
          'destinationCity',
          'destinationCountry',
        ],
      },
    );
    if (!tours.length) return;

    for (const tour of tours) {
      Object.assign(tour, nextDepartureDates(tour.departures.getItems()));
      // Both identities hash the next departure (tour.fingerprint.ts).
      tour.fingerprint = computeTourFingerprint(tour);
      for (const variant of tour.variants) {
        variant.fingerprint = computeVariantFingerprint({
          destination: tour.destination,
          destinationCity: tour.destinationCity,
          destinationCountry: tour.destinationCountry,
          departureDate: tour.departureDate,
          returnDate: tour.returnDate,
          nights: tour.nights,
          flightType: variant.flightType ?? tour.flightType,
          hotelName: variant.hotelName,
        });
      }
    }
    await this.em.flush();
    this.logger.log(`Moved ${tours.length} tour(s) to their next departure`);
  }
}
