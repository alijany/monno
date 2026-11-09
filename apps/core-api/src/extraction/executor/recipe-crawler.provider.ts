import { Agent } from 'https';
import { HttpService } from '@nestjs/axios';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  CrawlContext,
  CrawlerProvider,
  ProviderMetadata,
  RawCrawlItem,
} from 'src/crawler/providers/crawler-provider.interface';
import { CrawlerAuthProvider } from 'src/crawler/providers/crawler-auth.interface';
import { CheerioFetchClient } from 'src/crawler/providers/cheerio/cheerio-fetch.helper';
import { NoopCrawlerAuthProvider } from 'src/crawler/providers/cheerio/noop-crawler-auth.provider';
import { AGENCY_SITE_KEY } from '../extraction.constants';
import { ExtractionRecipeService } from '../recipe/recipe.service';
import { parseRecipe } from '../recipe/recipe.schema';
import { RecipeExecutor } from './recipe-executor';

/**
 * The one generic provider serving every agency-website target (E1-9): per
 * target it loads the ACTIVE recipe version, interprets it with
 * {@link RecipeExecutor} on the plain-HTTP path, reports structured run
 * health through the engine port, and emits standard `RawCrawlItem[]` that
 * `TourSink` (M1) consumes unmodified.
 */
@Injectable()
export class RecipeCrawlerProvider implements CrawlerProvider {
  private readonly logger = new Logger(RecipeCrawlerProvider.name);

  readonly metadata: ProviderMetadata = {
    siteKey: AGENCY_SITE_KEY,
    displayName: 'Agency site (recipe executor)',
    requiresAuth: false,
  };

  constructor(
    private readonly http: HttpService,
    private readonly configService: ConfigService,
    private readonly recipeService: ExtractionRecipeService,
  ) {}

  getAuthProvider(): CrawlerAuthProvider {
    return new NoopCrawlerAuthProvider();
  }

  async crawl(ctx: CrawlContext): Promise<RawCrawlItem[]> {
    const recipeEntity = await this.recipeService.getActiveForTarget(
      ctx.targetId,
    );
    // Stored specs are re-validated on load: a spec written against an older
    // vocabulary that no longer parses must fail loudly, not run half-blind.
    const recipe = parseRecipe(recipeEntity.spec);

    const fetchClient = new CheerioFetchClient(this.http, this.configService);
    const fetchOpts = {
      headers: recipe.http.headers,
      httpsAgent: recipe.http.insecureTls
        ? new Agent({ rejectUnauthorized: false })
        : undefined,
      signal: ctx.signal,
    };

    const executor = new RecipeExecutor(
      { fetch: (url) => fetchClient.fetch(url, fetchOpts) },
      recipe,
      {
        baseUrl: ctx.baseUrl,
        recipeVersion: recipeEntity.version,
        maxUrls: positiveOrUndefined(ctx.params?.maxUrls),
        maxDepth: positiveOrUndefined(ctx.params?.maxDepth),
        recordStep: ctx.recordStep,
        signal: ctx.signal,
      },
    );

    const { items, health } = await executor.run();
    ctx.reportHealth?.(health);
    // A run that lost ownership or ran out of time saw an unknown part of the
    // site; its items must not reach the sink.
    ctx.signal?.throwIfAborted();

    if (health.pages.fetched === 0) {
      throw new Error(
        `Recipe v${recipeEntity.version} fetched no pages for target ${ctx.targetId} (${health.pages.failed} fetch failure(s))`,
      );
    }
    this.logger.log(
      `Target ${ctx.targetId} recipe v${recipeEntity.version}: ${health.pages.fetched} pages, ${items.length} items, ${health.failures.length} failure kind(s)`,
    );
    return items;
  }
}

function positiveOrUndefined(value: unknown): number | undefined {
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? num : undefined;
}
