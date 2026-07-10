import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { CheerioAPI, load } from 'cheerio';
import { CrawlTargetService } from '../../targets/crawl-target.service';
import {
  CrawlContext,
  CrawlerProvider,
  ProviderMetadata,
  RawCrawlItem,
} from '../crawler-provider.interface';
import { CrawlerAuthProvider } from '../crawler-auth.interface';
import { CheerioFetchClient, CheerioFetchError } from './cheerio-fetch.helper';
import { resolveNextPageUrl } from './cheerio-pagination.helper';
import { CheerioSiteConfig } from './cheerio-site-config.interface';
import { NoopCrawlerAuthProvider } from './noop-crawler-auth.provider';

/** Safety ceiling on pages crawled per run, used when nothing else bounds it. */
const DEFAULT_MAX_PAGES = 10;

/**
 * Abstract base for a lightweight, HTTP-only crawler provider — for public
 * sites that already render their listing HTML server-side, so no
 * `BrowserGateway`/Camoufox is needed. Handles fetching (with retry/backoff),
 * pagination, and debug-step recording generically; a concrete subclass only
 * implements site-specific config parsing and item extraction.
 *
 * See docs/developer/cheerio-crawler-provider.md.
 */
export abstract class CheerioCrawlerProvider implements CrawlerProvider {
  private readonly fetchClient: CheerioFetchClient;

  constructor(
    protected readonly http: HttpService,
    protected readonly configService: ConfigService,
    protected readonly targetService: CrawlTargetService,
  ) {
    this.fetchClient = new CheerioFetchClient(http, configService);
  }

  abstract readonly metadata: ProviderMetadata;

  /** Default: public/no-auth. Override only if a subclass needs real auth. */
  getAuthProvider(): CrawlerAuthProvider {
    return new NoopCrawlerAuthProvider();
  }

  /**
   * Cast/validate the target's persisted `config` JSON into a typed
   * {@link CheerioSiteConfig}. Throw a clear error if required fields
   * (e.g. `itemSelector`, or a `pagination.mode`'s companion field) are
   * missing — fail fast rather than crawling with a bad config.
   */
  protected abstract getSiteConfig(
    raw: Record<string, unknown> | undefined,
    ctx: CrawlContext,
  ): CheerioSiteConfig;

  /** Turn one fetched + parsed listing page into raw items. */
  protected abstract parseListPage(
    $: CheerioAPI,
    page: {
      ctx: CrawlContext;
      config: CheerioSiteConfig;
      url: string;
      pageNumber: number;
    },
  ): RawCrawlItem[];

  /** Optional hook: build the first request URL. Default: `ctx.baseUrl`. */
  protected buildStartUrl(
    ctx: CrawlContext,
    config: CheerioSiteConfig,
  ): string {
    void config;
    return ctx.baseUrl;
  }

  /** Fetch -> parse -> paginate loop. Not meant to be overridden. */
  async crawl(ctx: CrawlContext): Promise<RawCrawlItem[]> {
    const target = await this.targetService.getByIdOrThrow(ctx.targetId);
    const config = this.getSiteConfig(target.config, ctx);

    const runMaxPages = Number(ctx.params?.maxPages);
    const maxPages = Math.min(
      Number.isFinite(runMaxPages) && runMaxPages > 0
        ? runMaxPages
        : DEFAULT_MAX_PAGES,
      config.pagination?.maxPages ?? DEFAULT_MAX_PAGES,
    );
    const crawlDelayMs = Number(ctx.params?.crawlDelayMs) || 0;

    const items: RawCrawlItem[] = [];
    let url = this.buildStartUrl(ctx, config);
    let pageNumber = 1;

    while (true) {
      await ctx.recordStep?.({
        name: 'fetch:start',
        url,
        info: `page ${pageNumber}`,
      });

      let html: string;
      try {
        const result = await this.fetchClient.fetch(url, {
          headers: config.headers,
        });
        html = result.html;
        await ctx.recordStep?.({
          name: 'fetch:end',
          url,
          info: `HTTP ${result.status}`,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        await ctx.recordStep?.({
          name: 'fetch:error',
          url,
          info: message,
          level: 'error',
        });
        if (pageNumber === 1) throw err as CheerioFetchError;
        // Best-effort: keep what earlier pages already produced.
        break;
      }

      const $ = load(html);

      let pageItems: RawCrawlItem[];
      try {
        pageItems = this.parseListPage($, {
          ctx,
          config,
          url,
          pageNumber,
        });
        await ctx.recordStep?.({
          name: 'parse:page',
          url,
          info: `${pageItems.length} item(s)`,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        await ctx.recordStep?.({
          name: 'parse:error',
          url,
          info: message,
          level: 'error',
        });
        if (pageNumber === 1) throw err;
        break;
      }

      items.push(...pageItems);

      if (pageItems.length === 0) {
        await ctx.recordStep?.({ name: 'paginate:stop', info: 'empty-page' });
        break;
      }
      if (pageNumber >= maxPages) {
        await ctx.recordStep?.({
          name: 'paginate:stop',
          info: 'max-pages-reached',
        });
        break;
      }

      const nextUrl = resolveNextPageUrl(url, $, config, pageNumber);
      if (!nextUrl) {
        await ctx.recordStep?.({
          name: 'paginate:stop',
          info: 'no-next-link',
        });
        break;
      }

      if (crawlDelayMs > 0) await this.sleep(crawlDelayMs);
      url = nextUrl;
      pageNumber += 1;
    }

    return items;
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
