import { Injectable, OnModuleInit } from '@nestjs/common';
import { CrawlGateRegistry } from 'src/crawler/gate/crawl-gate.registry';
import { CrawlerProviderRegistry } from 'src/crawler/providers/crawler-provider.registry';
import { RecipeCrawlerProvider } from './executor/recipe-crawler.provider';
import { AgencySiteCrawlGate } from './provisioning/agency-site.crawl-gate';

/**
 * Wires the recipe executor into the generic crawl engine under the shared
 * `agency-site` siteKey — the provider half of the seam whose sink half
 * (`TourSink`) the tour module registered in M1, plus the gate half that lets
 * an agency's own state stop its crawl (§2.10).
 */
@Injectable()
export class ExtractionCrawlRegistration implements OnModuleInit {
  constructor(
    private readonly providerRegistry: CrawlerProviderRegistry,
    private readonly provider: RecipeCrawlerProvider,
    private readonly gateRegistry: CrawlGateRegistry,
    private readonly gate: AgencySiteCrawlGate,
  ) {}

  onModuleInit(): void {
    this.providerRegistry.register(this.provider);
    this.gateRegistry.register(this.provider.metadata.siteKey, this.gate);
  }
}
