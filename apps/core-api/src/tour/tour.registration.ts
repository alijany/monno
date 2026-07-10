import { Injectable, OnModuleInit } from '@nestjs/common';
import { CrawlResultSinkRegistry } from 'src/crawler/sink/crawl-sink.registry';
import { AGENCY_SITE_KEY } from 'src/extraction/extraction.constants';
import { TourSink } from './tour.sink';

/**
 * Wires the tour domain into the generic crawl engine: every agency-website
 * target (shared `agency-site` siteKey) persists through {@link TourSink}.
 * The matching provider (the recipe executor) registers from the extraction
 * module in M2.
 */
@Injectable()
export class TourCrawlRegistration implements OnModuleInit {
  constructor(
    private readonly sinkRegistry: CrawlResultSinkRegistry,
    private readonly sink: TourSink,
  ) {}

  onModuleInit(): void {
    this.sinkRegistry.register(AGENCY_SITE_KEY, this.sink);
  }
}
