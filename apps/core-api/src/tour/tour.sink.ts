import { EntityRepository } from '@mikro-orm/core';
import { InjectRepository } from '@mikro-orm/nestjs/mikro-orm.common';
import { Injectable, Logger } from '@nestjs/common';
import { AgencyChannelEntity } from 'src/agency/agency-channel.entity';
import { RawCrawlItem } from 'src/crawler/providers/crawler-provider.interface';
import {
  CrawlResultSink,
  CrawlSinkContext,
  CrawlSinkResult,
} from 'src/crawler/sink/crawl-sink.interface';
import { normalizeNumbers } from 'src/libs/utils/pipe.normalizeNumbers';
import {
  TourCapacityStatus,
  TourPriceBasis,
  TourSourceStatus,
} from './tour.constants';
import { TourEntity } from './tour.entity';
import { computeTourFingerprint } from './tour.fingerprint';

/**
 * The `data` bag shape the recipe executor (and any other tour provider)
 * emits. Everything is optional — a value the extractor couldn't produce is
 * stored as an explicit unknown, never guessed.
 */
export interface TourItemData {
  title?: string;
  destination?: string;
  origin?: string;
  hotelName?: string;
  hotelStars?: number | string;
  flightType?: string;
  nights?: number | string;
  services?: string[];
  /** ISO date strings; `*Raw` keep the source (e.g. Jalali) text. */
  departureDate?: string;
  returnDate?: string;
  departureDateRaw?: string;
  returnDateRaw?: string;
  priceAmount?: number | string;
  priceCurrency?: string;
  priceBasis?: string;
  capacityStatus?: string;
  images?: string[];
}

/**
 * Persists crawled tours (E1-9 → E1-1). Resolves the owning agency through
 * the channel row linked to the crawl target, upserts by
 * `(agency, channel, externalId)`, and refreshes `sourceSeenAt` so change
 * detection can mark unseen tours later (grace-period logic lands in M5).
 */
@Injectable()
export class TourSink implements CrawlResultSink {
  private readonly logger = new Logger(TourSink.name);

  constructor(
    @InjectRepository(TourEntity)
    private readonly tourRepository: EntityRepository<TourEntity>,
    @InjectRepository(AgencyChannelEntity)
    private readonly channelRepository: EntityRepository<AgencyChannelEntity>,
  ) {}

  async consume(
    items: RawCrawlItem[],
    ctx: CrawlSinkContext,
  ): Promise<CrawlSinkResult> {
    const channel = await this.channelRepository.findOne(
      { crawlTarget: ctx.target.id },
      { populate: ['agency'] },
    );
    if (!channel) {
      throw new Error(
        `No agency channel is linked to crawl target ${ctx.target.id} (${ctx.target.name}) — link one before crawling.`,
      );
    }
    // Hard product rule: no ingestion without recorded consent (opt-in).
    if (!channel.optIn) {
      throw new Error(
        `Agency channel ${channel.id} has no recorded opt-in consent — refusing to ingest.`,
      );
    }

    const result: CrawlSinkResult = { created: 0, updated: 0, skipped: 0 };
    const seenAt = new Date();

    for (const item of items) {
      if (!item.externalId) {
        result.skipped += 1;
        continue;
      }

      const fields = this.mapItem(item);
      const existing = await this.tourRepository.findOne({
        agency: channel.agency.id,
        channel: channel.type,
        externalId: item.externalId,
      });

      if (!existing) {
        const tour = this.tourRepository.create({
          agency: channel.agency,
          sourceChannel: channel,
          channel: channel.type,
          externalId: item.externalId,
          sourceSeenAt: seenAt,
          raw: this.rawPayload(item),
          ...fields,
        });
        tour.fingerprint = computeTourFingerprint(tour);
        this.em().persist(tour);
        result.created += 1;
        continue;
      }

      existing.sourceSeenAt = seenAt;
      existing.sourceStatus = TourSourceStatus.ACTIVE;
      if (this.applyChanges(existing, fields, item)) {
        result.updated += 1;
      } else {
        result.skipped += 1;
      }
    }

    await this.em().flush();
    this.logger.log(
      `Target ${ctx.target.id} (job ${ctx.job.id}): ${result.created} created, ${result.updated} updated, ${result.skipped} skipped`,
    );
    return result;
  }

  private em() {
    return this.tourRepository.getEntityManager();
  }

  /** Assigns changed fields only; returns whether anything real changed. */
  private applyChanges(
    tour: TourEntity,
    fields: Partial<TourEntity>,
    item: RawCrawlItem,
  ): boolean {
    let changed = false;
    for (const [key, value] of Object.entries(fields) as [
      keyof TourEntity,
      unknown,
    ][]) {
      if (!isSameValue(tour[key], value)) {
        Object.assign(tour, { [key]: value });
        changed = true;
      }
    }
    if (changed) {
      tour.raw = this.rawPayload(item);
      tour.fingerprint = computeTourFingerprint(tour);
    }
    return changed;
  }

  /**
   * Coerce the loosely-typed provider `data` bag into typed tour fields.
   * Keys the extractor produced nothing for are omitted entirely: a missing
   * value must not overwrite stored data (an extraction gap is a
   * FIELD_MISSING failure, not a delete) — "unknown" is only set when the
   * extractor emits it explicitly.
   */
  private mapItem(item: RawCrawlItem): Partial<TourEntity> {
    const data = (item.data ?? {}) as TourItemData;
    return stripUndefined({
      title: asString(data.title),
      destination: asString(data.destination),
      origin: asString(data.origin),
      hotelName: asString(data.hotelName),
      hotelStars: asInt(data.hotelStars),
      flightType: asString(data.flightType),
      nights: asInt(data.nights),
      services: asStringArray(data.services),
      departureDate: asDate(data.departureDate),
      returnDate: asDate(data.returnDate),
      departureDateRaw: asString(data.departureDateRaw),
      returnDateRaw: asString(data.returnDateRaw),
      priceAmount: asInt(data.priceAmount),
      priceCurrency: asString(data.priceCurrency) ?? 'IRT',
      priceBasis: asEnum(data.priceBasis, TourPriceBasis),
      capacityStatus: asEnum(data.capacityStatus, TourCapacityStatus),
      sourceUrl: asString(item.sourceUrl),
      images: asStringArray(data.images),
    });
  }

  private rawPayload(item: RawCrawlItem): Record<string, unknown> {
    return { data: item.data, raw: item.raw };
  }
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): T {
  return Object.fromEntries(
    Object.entries(obj).filter(([, v]) => v !== undefined),
  ) as T;
}

function asString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length ? trimmed : undefined;
}

function asInt(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.trunc(value);
  }
  if (typeof value === 'string') {
    const parsed = parseInt(normalizeNumbers(value).replace(/[^\d-]/g, ''), 10);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

function asDate(value: unknown): Date | undefined {
  if (typeof value !== 'string' || !value.trim()) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function asStringArray(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const items = value.filter(
    (v): v is string => typeof v === 'string' && v.trim().length > 0,
  );
  return items.length ? items : undefined;
}

function asEnum<T extends Record<string, string>>(
  value: unknown,
  enumType: T,
): T[keyof T] | undefined {
  if (typeof value !== 'string') return undefined;
  return Object.values(enumType).includes(value)
    ? (value as T[keyof T])
    : undefined;
}

function isSameValue(a: unknown, b: unknown): boolean {
  if (a instanceof Date || b instanceof Date) {
    const at = a instanceof Date ? a.getTime() : a;
    const bt = b instanceof Date ? b.getTime() : b;
    return at === bt;
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    return JSON.stringify(a) === JSON.stringify(b);
  }
  return (a ?? undefined) === (b ?? undefined);
}
