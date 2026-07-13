import { Injectable, OnModuleInit } from '@nestjs/common';
import { CrawlerProviderRegistry } from 'src/crawler/providers/crawler-provider.registry';
import { RecipeCrawlerProvider } from './executor/recipe-crawler.provider';

/**
 * Wires the recipe executor into the generic crawl engine under the shared
 * `agency-site` siteKey — the provider half of the seam whose sink half
 * (`TourSink`) the tour module registered in M1.
 */
@Injectable()
export class ExtractionCrawlRegistration implements OnModuleInit {
  constructor(
    private readonly providerRegistry: CrawlerProviderRegistry,
    private readonly provider: RecipeCrawlerProvider,
  ) {}

  onModuleInit(): void {
    this.providerRegistry.register(this.provider);
  }
}
