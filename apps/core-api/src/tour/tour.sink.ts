import { EntityRepository } from '@mikro-orm/core';
import { InjectRepository } from '@mikro-orm/nestjs/mikro-orm.common';
import { Injectable, Logger } from '@nestjs/common';
import { AgencyChannelEntity } from 'src/agency/agency-channel.entity';
import { AgencyNotifier } from 'src/agency/agency.notifier';
import { RawCrawlItem } from 'src/crawler/providers/crawler-provider.interface';
import {
  CrawlResultSink,
  CrawlSinkContext,
  CrawlSinkResult,
} from 'src/crawler/sink/crawl-sink.interface';
import { CrawlFieldHealth } from 'src/crawler/jobs/crawl-health.types';
import { ExchangeRateService } from 'src/exchange-rate/exchange-rate.service';
import { normalizeNumbers } from 'src/libs/utils/pipe.normalizeNumbers';
import { NotificationEvent } from 'src/notification/notification.constants';
import {
  LocationResolutionStatus,
  LocationResolverService,
} from 'src/locations/locations.resolver.service';
import {
  TourCapacityStatus,
  TourChangeKind,
  TourLocationResolution,
  TourPriceBasis,
  TourSourceStatus,
} from './tour.constants';
import { TourChangeEntity } from './tour-change.entity';
import { TourDepartureEntity } from './tour-departure.entity';
import { nextDepartureDates } from './tour.departure';
import { TourEntity } from './tour.entity';
import { TourHotelMatchService } from './tour.hotel-match.service';
import { TourImageMirrorService } from './tour.image-mirror.service';
import { TourVariantEntity } from './tour-variant.entity';
import {
  computeTourFingerprint,
  computeVariantFingerprint,
} from './tour.fingerprint';
import { applyTourPricing, computeVariantKey } from './tour.variant.helper';

/** One sellable variant (hotel option) as the extractor emits it (M2.5). */
export interface TourVariantData {
  hotelName?: string;
  hotelStars?: number | string;
  roomBasis?: string;
  flightType?: string;
  priceAmount?: number | string;
  priceCurrency?: string;
  /** The "+ 149,900,000 تومان" of a mixed-currency price. */
  priceAddOnAmount?: number | string;
  priceAddOnCurrency?: string;
  priceBasis?: string;
  capacityStatus?: string;
  sortOrder?: number;
}

/** One date the source offers the tour on, as the extractor emits it. */
export interface TourDepartureData {
  departureDate?: string;
  returnDate?: string;
  departureDateRaw?: string;
  returnDateRaw?: string;
  priceAmount?: number | string;
  priceCurrency?: string;
  priceAddOnAmount?: number | string;
  priceAddOnCurrency?: string;
  capacityStatus?: string;
  sortOrder?: number;
}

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
  /** The "+ 149,900,000 تومان" of a mixed-currency price. */
  priceAddOnAmount?: number | string;
  priceAddOnCurrency?: string;
  priceBasis?: string;
  capacityStatus?: string;
  images?: string[];
  /** Sellable variants (hotel options), when the recipe extracts them (M2.5). */
  variants?: TourVariantData[];
  /** Every date offered, when the recipe has a `departures` group. */
  departures?: TourDepartureData[];
}

/** Every outcome of one run, before the legacy `skipped` total is derived. */
type TourSinkCounts = Required<
  Omit<CrawlSinkResult, 'skipped' | 'fieldHealth' | 'changesRecorded'>
>;

/** A variant coerced into typed fields, ready to upsert. */
interface MappedVariant {
  /** Undefined when the row has no hotel/room identity — not a real SKU. */
  variantKey?: string;
  hotelName?: string;
  hotelStars?: number;
  roomBasis?: string;
  flightType?: string;
  /** `null` = a price was extracted that the whole-unit column cannot hold. */
  priceAmount?: number | null;
  priceCurrency: string;
  /** Null when a price was read without an add-on; undefined when no price was read. */
  priceAddOnAmount?: number | null;
  priceAddOnCurrency?: string | null;
  priceBasis: TourPriceBasis;
  soldOut: boolean;
  sortOrder?: number;
  raw: Record<string, unknown>;
}

/**
 * A departure coerced into typed fields; its date is its identity, null for a
 * tour that announces none. An absent key is a value the page did not state.
 */
type MappedDeparture = Pick<TourDepartureEntity, 'departureDate'> &
  Partial<
    Pick<
      TourDepartureEntity,
      | 'returnDate'
      | 'departureDateRaw'
      | 'returnDateRaw'
      | 'priceAmount'
      | 'priceCurrency'
      | 'priceAddOnAmount'
      | 'priceAddOnCurrency'
      | 'soldOut'
      | 'soldOutConfirmedAt'
      | 'sortOrder'
    >
  >;

/**
 * Persists crawled tours (E1-9 → E1-1). Resolves the owning agency through
 * the channel row linked to the crawl target, upserts by
 * `(agency, channel, externalId)`, and refreshes `sourceSeenAt`.
 *
 * It also runs the other half of change detection: what happened to the tours
 * the run *didn't* send. That is only answerable when the run saw the whole
 * site, so it is gated on `ctx.health.traversal.complete` — an absent report
 * reads as incomplete. One complete miss is caution
 * (`candidate_removed`, still published); a second consecutive one is
 * confirmation (`removed`). Seeing a missing tour again restores it in the
 * same run. Content and lifecycle share the single flush below, so a failure
 * cannot leave half a removal decision behind.
 *
 * Every meaningful outcome also leaves a {@link TourChangeEntity} in that same
 * unit of work (E1-13), which is what lets an operator ask *which* tours a run
 * created, changed or retired. Unchanged tours, rejected items and the
 * absences an incomplete run deliberately did not reconcile record nothing.
 */
@Injectable()
export class TourSink implements CrawlResultSink {
  private readonly logger = new Logger(TourSink.name);

  constructor(
    @InjectRepository(TourEntity)
    private readonly tourRepository: EntityRepository<TourEntity>,
    @InjectRepository(TourVariantEntity)
    private readonly variantRepository: EntityRepository<TourVariantEntity>,
    @InjectRepository(TourChangeEntity)
    private readonly changeRepository: EntityRepository<TourChangeEntity>,
    @InjectRepository(AgencyChannelEntity)
    private readonly channelRepository: EntityRepository<AgencyChannelEntity>,
    private readonly locationResolver: LocationResolverService,
    private readonly imageMirror: TourImageMirrorService,
    /**
     * Only for the first import (below). One-way, through the edge
     * `TourModule` already has onto `AgencyModule`.
     */
    private readonly notifier: AgencyNotifier,
    private readonly hotelMatcher: TourHotelMatchService,
    /** Ranks mixed-currency hotel options by their toman value. */
    private readonly exchangeRates: ExchangeRateService,
    @InjectRepository(TourDepartureEntity)
    private readonly departureRepository: EntityRepository<TourDepartureEntity>,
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

    // Counted before the loop so "this agency had no tours" is a fact about the
    // state the run started from, not about what it just wrote.
    const toursBeforeRun = await this.tourRepository.count({
      agency: channel.agency.id,
    });

    const counts: TourSinkCounts = {
      created: 0,
      updated: 0,
      unchanged: 0,
      rejected: 0,
      candidateRemoved: 0,
      removed: 0,
      reactivated: 0,
    };
    /** Ids of stored tours this run observed — the input to reconciliation. */
    const seenTourIds: number[] = [];
    /**
     * Tours this run created. They have no id until the flush, so
     * `seenTourIds` cannot name them — and the reconciliation query
     * auto-flushes them into the very result it filters.
     */
    const createdThisRun = new Set<TourEntity>();
    const resolutionHealth = emptyFieldHealth();
    const mirrorHealth = emptyFieldHealth();
    const stagedUploads: string[] = [];
    const orphanedImages: string[] = [];
    // The engine stamps the observation and its frozen deadline; a caller
    // without one has observed now, under no known schedule.
    const seenAt = ctx.observedAt ?? new Date();
    const freshUntil = ctx.freshUntil ?? null;
    const rates = await this.exchangeRates.currentRates(seenAt);
    /**
     * The `(tour, kind)` events this job already recorded, so a re-processed
     * job adds nothing twice — the in-memory half of the unique constraint on
     * `(job, tour, kind)`, which would otherwise fail the whole re-run.
     */
    const recorded = new Set<string>(
      (await this.changeRepository.find({ job: ctx.job.id })).map(
        (change) => `${change.tour.id}:${change.kind}`,
      ),
    );

    try {
      for (const item of items) {
        if (!item.externalId) {
          // No stable identity, so it can be neither upserted nor matched to a
          // stored row. The executor reports the same drop as an incomplete
          // traversal, which is what stops it reading as a removal.
          counts.rejected += 1;
          continue;
        }

        const variants = this.mapVariants(item);
        const fields = this.mapItem(item);
        // Assigned on every run rather than only at creation, so an operator
        // correcting a channel's language relabels its existing tours on the
        // next crawl instead of leaving them split across two answers.
        fields.contentLanguage = channel.contentLanguage;
        const sourceImages = asStringArray(
          ((item.data ?? {}) as TourItemData).images,
        );
        applyTourPricing(fields, variants, rates);
        await this.resolveLocations(fields, resolutionHealth);

        const existing = await this.tourRepository.findOne(
          {
            agency: channel.agency.id,
            channel: channel.type,
            externalId: item.externalId,
          },
          // The fingerprint hashes the place's permanent key, which an unloaded
          // reference does not carry.
          { populate: ['destinationCity', 'destinationCountry'] },
        );

        // Before the tour is written: its own dates, and so its fingerprint,
        // follow the departure rows.
        const departures = await this.mergeDepartures(
          existing,
          item,
          ctx.health?.traversal?.complete === true,
        );
        Object.assign(fields, departures.tourDates);

        if (sourceImages) {
          const mirrored = await this.imageMirror.mirror(
            sourceImages,
            existing?.images ?? [],
            existing?.imageSources ?? [],
            channel.agency.id,
          );
          fields.images = mirrored.images;
          fields.imageSources = mirrored.imageSources;
          mergeFieldHealth(mirrorHealth, mirrored.health);
          stagedUploads.push(...mirrored.uploaded);
          orphanedImages.push(...mirrored.orphans);
        }

        let tour: TourEntity;
        if (!existing) {
          tour = this.tourRepository.create({
            agency: channel.agency,
            sourceChannel: channel,
            channel: channel.type,
            externalId: item.externalId,
            sourceSeenAt: seenAt,
            sourceFreshUntil: freshUntil ?? undefined,
            raw: this.rawPayload(item),
            ...fields,
          });
          tour.fingerprint = computeTourFingerprint(tour);
          this.em().persist(tour);
          createdThisRun.add(tour);
          counts.created += 1;
          this.recordChange(
            ctx,
            tour,
            TourChangeKind.CREATED,
            recorded,
            `new:${item.externalId}`,
          );
        } else {
          existing.sourceSeenAt = seenAt;
          existing.sourceFreshUntil = freshUntil as Date | undefined;
          // Seeing it again ends the grace period in this same run — the site
          // is the authority, and a tour that came back needs no manual repair.
          if (existing.sourceStatus !== TourSourceStatus.ACTIVE) {
            counts.reactivated += 1;
            this.recordChange(
              ctx,
              existing,
              TourChangeKind.REACTIVATED,
              recorded,
            );
          }
          existing.sourceStatus = TourSourceStatus.ACTIVE;
          const fieldsChanged = this.applyChanges(existing, fields, item);
          if (departures.changed) existing.raw = this.rawPayload(item);
          if (fieldsChanged || departures.changed) {
            counts.updated += 1;
            // A restored tour whose content also moved is two facts, and the
            // timeline says both: it came back, and it came back different.
            this.recordChange(ctx, existing, TourChangeKind.UPDATED, recorded);
          } else {
            counts.unchanged += 1;
          }
          seenTourIds.push(existing.id);
          tour = existing;
        }

        for (const departure of departures.added) {
          this.em().persist(
            this.departureRepository.create({ ...departure, tour }),
          );
        }
        await this.upsertVariants(tour, variants, seenAt);
      }

      await this.reconcileUnseen(
        channel,
        seenTourIds,
        createdThisRun,
        ctx,
        counts,
        recorded,
      );

      // One flush for content and lifecycle together: a run that dies here
      // must not leave a tour marked removed by a decision nothing else
      // recorded.
      await this.em().flush();
    } catch (error) {
      await Promise.all(
        stagedUploads.map((url) =>
          this.imageMirror.discard(url, channel.agency.id),
        ),
      );
      throw error;
    }

    // Replaced objects are deleted, and the owner told, only once the run is
    // durable: inside the engine's transaction this flush is not a commit yet.
    // Without a surrounding transaction the flush above was the commit, so the
    // deferred work runs before this call returns, as it always did.
    const deferred: (() => Promise<void>)[] = [];
    const afterCommit =
      ctx.afterCommit ?? ((work: () => Promise<void>) => deferred.push(work));
    const orphans = [...new Set(orphanedImages)];
    afterCommit(async () => {
      await Promise.all(
        orphans.map((url) => this.imageMirror.discard(url, channel.agency.id)),
      );
    });
    const result: CrawlSinkResult = {
      ...counts,
      // Recorded by this run, whatever it changed — the only honest way a
      // later reader tells "changed nothing" from "nothing was recording".
      changesRecorded: true,
      // Kept only so the admin job row keeps rendering; it is the sum of two
      // unrelated outcomes and answers nothing on its own.
      skipped: counts.unchanged + counts.rejected,
    };
    finalizeFieldHealth(resolutionHealth);
    finalizeFieldHealth(mirrorHealth);
    result.fieldHealth = {
      'destination.resolution': resolutionHealth,
      'images.mirror': mirrorHealth,
    };
    this.logger.log(
      `Target ${ctx.target.id} (job ${ctx.job.id}): ${counts.created} created, ` +
        `${counts.updated} updated, ${counts.unchanged} unchanged, ` +
        `${counts.rejected} rejected, ${counts.candidateRemoved} candidate-removed, ` +
        `${counts.removed} removed, ${counts.reactivated} reactivated`,
    );

    // The arrival of an agency's content is worth one message, once. Every
    // later run is silent: a recurring "12 tours updated" is the noisiest thing
    // this product could send, and the panel already shows the tours.
    if (toursBeforeRun === 0 && counts.created > 0) {
      const created = counts.created;
      afterCommit(() =>
        this.notifier.notifyOwner(
          channel.agency.id,
          NotificationEvent.TOURS_IMPORTED,
          {
            message: `Your website added ${created} tour${
              created === 1 ? '' : 's'
            } to the panel.`,
            link: '/dashboard/my-tours',
            metadata: { agencyId: channel.agency.id, count: created },
          },
        ),
      );
    }
    for (const work of deferred) await work();

    return result;
  }

  /**
   * The other half of change detection: what happened to the tours this run
   * never sent. Absence is only evidence when the run actually saw the whole
   * site, so an incomplete — or unreported — traversal reconciles nothing and
   * leaves every unseen tour exactly as it was.
   *
   * Scoped to `sourceChannel`, not to `(agency, channel type)`: a second
   * website channel's run must not be able to retire the first one's tours,
   * and a hand-entered tour has no source channel to disappear from.
   *
   * Two complete misses, not one. A tour vanishes from a listing for reasons
   * that have nothing to do with the agency selling it — so the first miss
   * only lowers confidence (`candidate_removed`, still on the public site)
   * and the second confirms it. Rows are never deleted: removal is a
   * reversible visibility state, and the next run may bring the tour back.
   */
  private async reconcileUnseen(
    channel: AgencyChannelEntity,
    seenTourIds: number[],
    createdThisRun: Set<TourEntity>,
    ctx: CrawlSinkContext,
    counts: TourSinkCounts,
    recorded: Set<string>,
  ): Promise<void> {
    if (!ctx.health?.traversal?.complete) {
      this.logger.log(
        `Target ${ctx.target.id} (job ${ctx.job.id}): traversal incomplete ` +
          `(${
            ctx.health?.traversal?.reasons.join(', ') ?? 'no health report'
          }) — ` +
          `no tour was retired from this run`,
      );
      return;
    }

    const where: Record<string, unknown> = {
      sourceChannel: channel.id,
      sourceStatus: { $ne: TourSourceStatus.REMOVED },
    };
    if (seenTourIds.length) where.id = { $nin: seenTourIds };

    const unseen = (await this.tourRepository.find(where)).filter(
      (tour) => !createdThisRun.has(tour),
    );
    for (const tour of unseen) {
      if (tour.sourceStatus === TourSourceStatus.ACTIVE) {
        tour.sourceStatus = TourSourceStatus.CANDIDATE_REMOVED;
        counts.candidateRemoved += 1;
        this.recordChange(ctx, tour, TourChangeKind.MISSING_ONCE, recorded);
      } else {
        tour.sourceStatus = TourSourceStatus.REMOVED;
        counts.removed += 1;
        this.recordChange(ctx, tour, TourChangeKind.REMOVED, recorded);
      }
    }
  }

  /**
   * Map the extracted destination/origin text onto structured locations
   * (docs/engine/tour-destination-resolution.md §4). Runs here rather than in
   * the extraction DSL because it needs a DB lookup, and the executor is
   * deliberately I/O-free.
   *
   * Only an unambiguous match sets the FKs; ambiguous and unmatched text leave
   * them null and keep the raw string, recording *why* so a review queue can
   * find them. Health is tracked so "the site stopped printing a destination"
   * (recipe repair) stays distinguishable from "it printed one we can't match"
   * (grow the alias table) — those need different fixes.
   */
  private async resolveLocations(
    fields: Partial<TourEntity>,
    health: CrawlFieldHealth,
  ): Promise<void> {
    if (fields.destination !== undefined) {
      health.attempted += 1;
      const resolved = await this.locationResolver.resolve(fields.destination);

      switch (resolved.status) {
        case LocationResolutionStatus.RESOLVED:
          health.matched += 1;
          health.filled += 1;
          fields.destinationCity = resolved.city;
          fields.destinationCountry = resolved.country;
          fields.destinationResolution = TourLocationResolution.RESOLVED;
          fields.destinationResolutionCandidates = undefined;
          break;
        case LocationResolutionStatus.AMBIGUOUS:
          // The gazetteer knew the name but couldn't pick a place — matched,
          // yet unusable. Same shape as a transform that matched text and
          // returned null rather than coercing it.
          health.matched += 1;
          health.transformFailed += 1;
          fields.destinationCity = undefined;
          fields.destinationCountry = undefined;
          fields.destinationResolution = TourLocationResolution.AMBIGUOUS;
          fields.destinationResolutionCandidates = resolved.candidates;
          break;
        default:
          fields.destinationCity = undefined;
          fields.destinationCountry = undefined;
          fields.destinationResolution = TourLocationResolution.UNMATCHED;
          fields.destinationResolutionCandidates = undefined;
      }
    }

    if (fields.origin !== undefined) {
      const resolved = await this.locationResolver.resolve(fields.origin);
      fields.originCity =
        resolved.status === LocationResolutionStatus.RESOLVED
          ? resolved.city
          : undefined;
    }
  }

  /**
   * Upsert a tour's departures by date, and derive the tour's own dates from
   * the result. Rows the page no longer lists become `removed` — but only on a
   * complete run, and only when the page listed some date at all: no parsed
   * date is an extraction gap (a recipe without the group, a redesigned date
   * picker), which removes nothing. New rows are returned for the caller to
   * persist once the tour exists.
   *
   * Once a person has set a row's sold-out flag, extraction stops writing it
   * (E4-4). The agency's "پر شد" and a sold-out badge on their own site are
   * both claims about the same fact, and theirs is the one they were asked to
   * make: a crawl that silently reverted it would turn the panel's one-tap
   * switch into a lie the agency only discovers from a traveler. The rule
   * holds from then on rather than for one crawl — an expiring guard is a
   * revert with a delay (docs/engine/e4-agency-shell.md §2.7).
   */
  private async mergeDepartures(
    tour: TourEntity | null,
    item: RawCrawlItem,
    completeRun: boolean,
  ): Promise<{
    added: MappedDeparture[];
    changed: boolean;
    tourDates: ReturnType<typeof nextDepartureDates>;
  }> {
    const existing = tour
      ? await this.departureRepository.find({ tour: tour.id })
      : [];
    const active = existing.filter(
      (row) => row.sourceStatus === TourSourceStatus.ACTIVE,
    );
    const listed = this.mapDepartures(item);
    const mapped = listed.length ? listed : this.mapOwnDeparture(item, active);

    const unseen = new Map(
      existing.map((row) => [row.departureDate?.getTime() ?? null, row]),
    );
    const added: MappedDeparture[] = [];
    let changed = false;

    for (const departure of mapped) {
      const key = departure.departureDate?.getTime() ?? null;
      const row = unseen.get(key);
      if (!row) {
        added.push(departure);
        continue;
      }
      unseen.delete(key);
      const next = stripUndefined({
        ...departure,
        sourceStatus: TourSourceStatus.ACTIVE,
      });
      if (row.soldOutConfirmedAt) delete next.soldOut;
      for (const [field, value] of Object.entries(next) as [
        keyof TourDepartureEntity,
        unknown,
      ][]) {
        if (isSameValue(row[field], value)) continue;
        Object.assign(row, { [field]: value });
        // Reordering the page's date picker is not a change to the tour.
        if (field !== 'sortOrder') changed = true;
      }
    }

    const undated = active.find((row) => !row.departureDate);
    const dated = mapped.some((departure) => departure.departureDate);
    if (undated && dated && undated.soldOutConfirmedAt) {
      // The agency said this tour is full before its dates were known, so the
      // dates start full rather than open behind its back.
      for (const departure of added) {
        departure.soldOut = undated.soldOut;
        departure.soldOutConfirmedAt = undated.soldOutConfirmedAt;
      }
    }

    for (const row of unseen.values()) {
      if (row.sourceStatus === TourSourceStatus.REMOVED) continue;
      const replaced =
        // Announced dates take over from "no date yet".
        (dated && row === undated) ||
        // The page states one date and stated another before: it moved.
        (dated && !listed.length && active.length === 1) ||
        (completeRun && listed.length > 0);
      if (!replaced) continue;
      row.sourceStatus = TourSourceStatus.REMOVED;
      changed = true;
    }

    return {
      added,
      changed: changed || added.length > 0,
      tourDates: nextDepartureDates([
        ...existing,
        ...added.map((departure) => ({
          ...departure,
          sourceStatus: TourSourceStatus.ACTIVE,
        })),
      ]),
    };
  }

  /** Coerce the executor's departure bags; one without a date is not one. */
  private mapDepartures(item: RawCrawlItem): MappedDeparture[] {
    const data = (item.data ?? {}) as TourItemData;
    const raw = Array.isArray(data.departures) ? data.departures : [];
    // "Sold out" said once for the whole page covers every date not said to be
    // available, an explicit "unknown" included.
    const pageSoldOut = statedSoldOut(data.capacityStatus) ?? false;
    const byDate = new Map<number, MappedDeparture>();
    raw.forEach((departure, index) => {
      const departureDate = asDate(departure.departureDate);
      if (!departureDate || byDate.has(departureDate.getTime())) return;
      const priceAmount = asAmount(departure.priceAmount);
      byDate.set(departureDate.getTime(), {
        departureDate,
        returnDate: asDate(departure.returnDate),
        departureDateRaw: asString(departure.departureDateRaw),
        returnDateRaw: asString(departure.returnDateRaw),
        priceAmount,
        priceCurrency:
          priceAmount === undefined
            ? undefined
            : priceAmount && (asString(departure.priceCurrency) ?? 'IRT'),
        ...mapAddOn(departure),
        soldOut:
          statedSoldOut(departure.capacityStatus) ||
          (pageSoldOut &&
            departure.capacityStatus !== TourCapacityStatus.AVAILABLE),
        sortOrder:
          typeof departure.sortOrder === 'number' ? departure.sortOrder : index,
      });
    });
    return [...byDate.values()];
  }

  /**
   * The departures of a page that lists none: the one date it states for the
   * tour itself, else the single undated row every dateless tour has. When
   * dates are already stored and none parsed this time, that is an extraction
   * gap: the stored dates stand, and only what the page says about capacity
   * reaches them.
   */
  private mapOwnDeparture(
    item: RawCrawlItem,
    active: TourDepartureEntity[],
  ): MappedDeparture[] {
    const data = (item.data ?? {}) as TourItemData;
    const soldOut = statedSoldOut(data.capacityStatus);
    const departureDate = asDate(data.departureDate);
    const stored = active.filter((row) => row.departureDate);
    if (!departureDate && stored.length) {
      return stored.map((row) => ({
        departureDate: row.departureDate,
        soldOut,
      }));
    }
    return [
      {
        departureDate: departureDate ?? null,
        returnDate: asDate(data.returnDate),
        departureDateRaw: asString(data.departureDateRaw),
        returnDateRaw: asString(data.returnDateRaw),
        soldOut,
      },
    ];
  }

  /**
   * Stage one change event beside the mutation that caused it (E1-13).
   *
   * Persisted, never flushed here: the event shares the run's single flush, so
   * a sink that throws leaves neither a changed tour nor an event claiming a
   * change nothing committed.
   *
   * `identity` is only passed for a tour created in this run: it has no id to
   * deduplicate by yet, and it cannot collide with an earlier attempt of the
   * same job, because that attempt would have created the row this one is
   * inserting.
   */
  private recordChange(
    ctx: CrawlSinkContext,
    tour: TourEntity,
    kind: TourChangeKind,
    recorded: Set<string>,
    identity = String(tour.id),
  ): void {
    const key = `${identity}:${kind}`;
    if (recorded.has(key)) return;
    recorded.add(key);
    this.em().persist(
      this.changeRepository.create({ job: ctx.job, tour, kind }),
    );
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
      // Its dates and its capacity are the departure rows' (`mergeDepartures`).
      // `null` survives stripUndefined on purpose: an unstorable price clears
      // the stored one instead of leaving a stale amount looking current.
      priceAmount: asAmount(data.priceAmount) as number | undefined,
      priceCurrency: asString(data.priceCurrency) ?? 'IRT',
      ...mapAddOn(data),
      priceBasis: asEnum(data.priceBasis, TourPriceBasis),
      sourceUrl: asString(item.sourceUrl),
    });
  }

  /** Coerce the loosely-typed variant bags the executor emitted (M2.5). */
  private mapVariants(item: RawCrawlItem): MappedVariant[] {
    const data = (item.data ?? {}) as TourItemData;
    const raw = Array.isArray(data.variants) ? data.variants : [];
    return raw.map((variant, index) => {
      const hotelName = asString(variant.hotelName);
      const roomBasis = asString(variant.roomBasis);
      return {
        variantKey: computeVariantKey(hotelName, roomBasis),
        hotelName,
        hotelStars: asInt(variant.hotelStars),
        roomBasis,
        flightType: asString(variant.flightType),
        priceAmount: asAmount(variant.priceAmount),
        priceCurrency: asString(variant.priceCurrency) ?? 'IRT',
        ...mapAddOn(variant),
        priceBasis:
          asEnum(variant.priceBasis, TourPriceBasis) ?? TourPriceBasis.UNKNOWN,
        soldOut: statedSoldOut(variant.capacityStatus) ?? false,
        sortOrder:
          typeof variant.sortOrder === 'number' ? variant.sortOrder : index,
        raw: variant as Record<string, unknown>,
      };
    });
  }

  /**
   * Upsert a tour's variants by `(tour, variantKey)`. Rows without a key are
   * folded into the price range (above) but never persisted as SKUs. A variant
   * present last crawl but absent now is marked REMOVED, never deleted — same
   * soft semantics as tours (a fetch gap must not drop an agency's real SKU).
   *
   * Options this crawl saw without a catalog hotel are then matched against
   * the catalog, which links them in place: the key, id, text, capacity and
   * order snapshots stay as they were. A linked option is never re-judged.
   */
  private async upsertVariants(
    tour: TourEntity,
    variants: MappedVariant[],
    seenAt: Date,
  ): Promise<void> {
    const keyed = variants.filter((v) => v.variantKey);
    const existing = tour.id
      ? await this.variantRepository.find({ tour: tour.id })
      : [];
    const byKey = new Map(existing.map((v) => [v.variantKey, v]));
    const seenKeys = new Set<string>();
    const unlinked = new Set<TourVariantEntity>();

    for (const mapped of keyed) {
      seenKeys.add(mapped.variantKey);
      const fingerprint = computeVariantFingerprint({
        destination: tour.destination,
        destinationCity: tour.destinationCity,
        destinationCountry: tour.destinationCountry,
        departureDate: tour.departureDate,
        returnDate: tour.returnDate,
        nights: tour.nights,
        flightType: mapped.flightType ?? tour.flightType,
        hotelName: mapped.hotelName,
      });

      const prev = byKey.get(mapped.variantKey);
      if (!prev) {
        const variant = this.variantRepository.create({
          tour,
          variantKey: mapped.variantKey,
          hotelName: mapped.hotelName,
          hotelStars: mapped.hotelStars,
          roomBasis: mapped.roomBasis,
          flightType: mapped.flightType,
          priceAmount: mapped.priceAmount ?? undefined,
          priceCurrency: mapped.priceCurrency,
          priceAddOnAmount: mapped.priceAddOnAmount ?? null,
          priceAddOnCurrency: mapped.priceAddOnCurrency ?? null,
          priceBasis: mapped.priceBasis,
          soldOut: mapped.soldOut,
          sortOrder: mapped.sortOrder,
          fingerprint,
          sourceSeenAt: seenAt,
          raw: mapped.raw,
        });
        this.em().persist(variant);
        // A later row on this page may describe the same hotel and room.
        byKey.set(mapped.variantKey, variant);
        unlinked.add(variant);
        continue;
      }

      prev.sourceSeenAt = seenAt;
      prev.sourceStatus = TourSourceStatus.ACTIVE;
      this.assignVariant(prev, mapped);
      prev.fingerprint = fingerprint;
      prev.raw = mapped.raw;
      if (!prev.hotel) unlinked.add(prev);
    }

    await this.hotelMatcher.matchOptions(tour, [...unlinked], this.em());

    for (const prev of existing) {
      if (
        !seenKeys.has(prev.variantKey) &&
        prev.sourceStatus !== TourSourceStatus.REMOVED
      ) {
        prev.sourceStatus = TourSourceStatus.REMOVED;
      }
    }
  }

  /** Assign only fields the extractor produced — a gap must not overwrite. */
  private assignVariant(prev: TourVariantEntity, mapped: MappedVariant): void {
    if (mapped.hotelName !== undefined) prev.hotelName = mapped.hotelName;
    if (mapped.hotelStars !== undefined) prev.hotelStars = mapped.hotelStars;
    if (mapped.roomBasis !== undefined) prev.roomBasis = mapped.roomBasis;
    if (mapped.flightType !== undefined) prev.flightType = mapped.flightType;
    if (mapped.priceAmount !== undefined) {
      prev.priceAmount = mapped.priceAmount as number | undefined;
    }
    if (mapped.priceCurrency !== undefined) {
      prev.priceCurrency = mapped.priceCurrency;
    }
    if (mapped.priceAddOnAmount !== undefined) {
      prev.priceAddOnAmount = mapped.priceAddOnAmount;
      prev.priceAddOnCurrency = mapped.priceAddOnCurrency ?? null;
    }
    if (mapped.priceBasis !== undefined) prev.priceBasis = mapped.priceBasis;
    // The same rule as a date's flag (`mergeDepartures`).
    if (prev.soldOutConfirmedAt == null) prev.soldOut = mapped.soldOut;
    if (mapped.sortOrder !== undefined) prev.sortOrder = mapped.sortOrder;
  }

  private rawPayload(item: RawCrawlItem): Record<string, unknown> {
    return { data: item.data, raw: item.raw };
  }
}

function emptyFieldHealth(): CrawlFieldHealth {
  return {
    attempted: 0,
    matched: 0,
    filled: 0,
    transformFailed: 0,
    fillRate: 0,
  };
}

function mergeFieldHealth(
  total: CrawlFieldHealth,
  current: CrawlFieldHealth,
): void {
  total.attempted += current.attempted;
  total.matched += current.matched;
  total.filled += current.filled;
  total.transformFailed += current.transformFailed;
}

function finalizeFieldHealth(health: CrawlFieldHealth): void {
  health.fillRate = health.attempted ? health.filled / health.attempted : 0;
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): T {
  return Object.fromEntries(
    Object.entries(obj).filter(([, v]) => v !== undefined),
  ) as T;
}

/**
 * The add-on of a mixed-currency price ("990 دلار + 149,900,000 تومان").
 * Whenever a price was read, its add-on is decided with it: absent from the
 * page means null, so a source that drops the "+ …" part clears the stored
 * one rather than leaving it to inflate the new price. When no price was
 * read, nothing is said about the add-on either. An add-on without a
 * currency, or one the column cannot hold, is not kept.
 */
function mapAddOn(data: {
  priceAmount?: unknown;
  priceAddOnAmount?: unknown;
  priceAddOnCurrency?: unknown;
}): { priceAddOnAmount?: number | null; priceAddOnCurrency?: string | null } {
  if (data.priceAmount === undefined) return {};
  const amount = asAmount(data.priceAddOnAmount) ?? null;
  const currency = asString(data.priceAddOnCurrency) ?? null;
  return amount != null && currency
    ? { priceAddOnAmount: amount, priceAddOnCurrency: currency }
    : { priceAddOnAmount: null, priceAddOnCurrency: null };
}

/**
 * Whether the source calls something sold out; undefined when it says nothing
 * about capacity. Recipes keep their three-value vocabulary, and an explicit
 * "unknown" is not a claim that it is full.
 */
function statedSoldOut(value: unknown): boolean | undefined {
  const stated = asEnum(value, TourCapacityStatus);
  return stated && stated === TourCapacityStatus.FILLED;
}

function asString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length ? trimmed : undefined;
}

/**
 * A whole number written as one. A string is read only when it *is* a
 * number: stripping everything else would turn "6 شب و 7 روز" into 67.
 */
function asInt(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.trunc(value);
  }
  if (typeof value === 'string') {
    const text = normalizeNumbers(value).trim();
    if (/^-?\d+$/.test(text)) return parseInt(text, 10);
  }
  return undefined;
}

/**
 * A price for the whole-unit amount columns. `undefined` = nothing extracted,
 * so the stored value stands; `null` = an amount was extracted that cannot be
 * stored truthfully — a fractional foreign price is an explicit unknown, not
 * a truncated one.
 */
function asAmount(value: unknown): number | null | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value === 'string' && !value.trim()) return undefined;
  const text = typeof value === 'string' ? normalizeNumbers(value).trim() : '';
  const amount =
    typeof value === 'number'
      ? value
      : /^\d+(\.\d+)?$/.test(text)
      ? Number(text)
      : NaN;
  return Number.isSafeInteger(amount) && amount > 0 ? amount : null;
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
