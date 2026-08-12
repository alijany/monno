import { HttpService } from '@nestjs/axios';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'crypto';
import { CrawlFieldHealth } from 'src/crawler/jobs/crawl-health.types';
import { CheerioFetchClient } from 'src/crawler/providers/cheerio/cheerio-fetch.helper';
import { TOUR_IMAGE_MAX_BYTES, TOUR_IMAGE_MIME_TYPES } from './tour.constants';
import { TourAssetService } from './tour.asset.service';
import { TourImageSource } from './tour.entity';

export interface TourImageMirrorResult {
  images: string[];
  imageSources: TourImageSource[];
  health: CrawlFieldHealth;
  /** New objects to remove if the caller cannot persist this mapping. */
  uploaded: string[];
  /** Old objects to remove only after the caller persists this mapping. */
  orphans: string[];
}

/** Mirrors a crawled tour's source-site images into agency-scoped storage. */
@Injectable()
export class TourImageMirrorService {
  private readonly logger = new Logger(TourImageMirrorService.name);
  private readonly fetchClient: CheerioFetchClient;

  constructor(
    http: HttpService,
    config: ConfigService,
    private readonly assets: TourAssetService,
  ) {
    this.fetchClient = new CheerioFetchClient(http, config);
  }

  /**
   * Builds a complete replacement mapping. A download failure keeps the
   * previous gallery atomically; successful work from that attempt is removed.
   */
  async mirror(
    sources: string[],
    previousImages: string[],
    previousSources: TourImageSource[],
    agencyId: number,
  ): Promise<TourImageMirrorResult> {
    const health = emptyHealth(sources.length);
    const bySource = new Map(
      previousSources.map((entry) => [entry.source, entry]),
    );
    const byHash = new Map(previousSources.map((entry) => [entry.hash, entry]));
    const stagedBySource = new Map<string, TourImageSource>();
    const mappedInOrder: TourImageSource[] = [];
    const uploaded: string[] = [];

    for (const source of sources) {
      const exact = stagedBySource.get(source) ?? bySource.get(source);
      if (exact) {
        mappedInOrder.push(exact);
        stagedBySource.set(source, exact);
        health.matched += 1;
        health.filled += 1;
        continue;
      }

      try {
        const fetched = await this.fetchClient.fetchBytes(
          source,
          TOUR_IMAGE_MAX_BYTES,
        );
        const mimetype = normalizeMime(fetched.contentType);
        if (!mimetype || !TOUR_IMAGE_MIME_TYPES.includes(mimetype)) {
          throw new Error(
            `Unsupported image MIME type: ${fetched.contentType ?? 'missing'}`,
          );
        }

        const hash = createHash('sha256').update(fetched.bytes).digest('hex');
        const duplicate = byHash.get(hash);
        const stored = duplicate
          ? duplicate.stored
          : await this.assets.storeBytes(fetched.bytes, mimetype, agencyId);
        if (!duplicate) uploaded.push(stored);

        const entry = { source, stored, hash };
        mappedInOrder.push(entry);
        stagedBySource.set(source, entry);
        byHash.set(hash, entry);
        health.matched += 1;
        health.filled += 1;
      } catch (error) {
        health.transformFailed += 1;
        this.logger.warn(
          `Could not mirror tour image ${source}: ${(error as Error).message}`,
        );
      }
    }

    health.fillRate = health.attempted ? health.filled / health.attempted : 0;

    if (health.transformFailed > 0) {
      await Promise.all(
        uploaded.map((url) => this.assets.discard(url, agencyId)),
      );
      return {
        images: previousImages,
        imageSources: previousSources,
        health,
        uploaded: [],
        orphans: [],
      };
    }

    const imageSources = [...stagedBySource.values()];
    const retained = new Set(imageSources.map((entry) => entry.stored));
    const orphans = [
      ...new Set(
        previousSources
          .map((entry) => entry.stored)
          .filter((stored) => !retained.has(stored)),
      ),
    ];

    return {
      images: mappedInOrder.map((entry) => entry.stored),
      imageSources,
      health,
      uploaded,
      orphans,
    };
  }

  /** Best-effort storage cleanup used by the sink around its DB commit. */
  discard(url: string, agencyId: number): Promise<void> {
    return this.assets.discard(url, agencyId);
  }
}

function normalizeMime(value?: string): string | undefined {
  return value?.split(';', 1)[0].trim().toLowerCase() || undefined;
}

function emptyHealth(attempted: number): CrawlFieldHealth {
  return {
    attempted,
    matched: 0,
    filled: 0,
    transformFailed: 0,
    fillRate: 0,
  };
}
