import { createHash } from 'crypto';
import { Agent } from 'https';
import { EntityRepository } from '@mikro-orm/core';
import { InjectRepository } from '@mikro-orm/nestjs/mikro-orm.common';
import { HttpService } from '@nestjs/axios';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { AiService } from 'src/ai/ai.service';
import { AiUsageService } from 'src/ai/services/ai-usage.service';
import { AiUsageType, DEFAULT_AI_MODEL } from 'src/ai/ai.constants';
import { CheerioFetchClient } from 'src/crawler/providers/cheerio/cheerio-fetch.helper';
import { RawCrawlItem } from 'src/crawler/providers/crawler-provider.interface';
import { S3StorageService } from 'src/storage/s3-storage.service';
import { RecipeExecutor } from '../executor/recipe-executor';
import {
  ExtractionRecipeEntity,
  RecipeStatus,
  RecipeValidationMeta,
} from '../recipe/recipe.entity';
import { parseRecipe } from '../recipe/recipe.schema';
import { Recipe } from '../recipe/recipe.types';
import { ExtractionRecipeService } from '../recipe/recipe.service';
import {
  GROUND_TRUTH_JSON_SCHEMA,
  GROUND_TRUTH_SYSTEM_PROMPT,
  GroundTruthExtraction,
  buildGroundTruthUserMessage,
  parseGroundTruth,
} from './ground-truth.schema';
import { trimHtmlForLlm } from './html-trim.helper';
import { SiteSampleEntity } from './site-sample.entity';
import {
  ValidationComparator,
  ValidationComparisonReport,
  comparableRecipeFields,
} from './validation.comparator';
import {
  CodedBadRequestException,
  CodedNotFoundException,
} from 'src/libs/error/error.exception.coded';

export interface ValidateRecipeOptions {
  /** Pages to label (default 12) — the run crawls until it has this many. */
  sampleSize?: number;
  /** Fetch budget for the sampling crawl (default 60). */
  maxUrls?: number;
  /** Ground-truth model override (default: EXTRACTION_VALIDATION_MODEL env). */
  model?: string;
}

export interface ValidationRunResult {
  recipeId: number;
  targetId: number;
  meta: RecipeValidationMeta;
  report: ValidationComparisonReport;
  /** Pages sampled and stored into the regression set. */
  sampleUrls: string[];
}

export interface RegressionRunResult {
  recipeId: number;
  targetId: number;
  report: ValidationComparisonReport;
  /** Regression rows replayed / skipped (no snapshot or snapshot unreachable). */
  replayed: number;
  skipped: { url: string; reason: string }[];
}

const DEFAULT_SAMPLE_SIZE = 12;
const DEFAULT_SAMPLING_MAX_URLS = 60;
const SNAPSHOT_FOLDER = 'extraction-samples';

/**
 * The M3 validation harness (§6.2 of the engine design, E1-3/E1-10):
 * execute a recipe over a sample of live pages, independently LLM-label the
 * same pages into the tour ground-truth schema, compare field-by-field
 * against the E1-3 gate, persist the outcome on the recipe version, and keep
 * the labeled pages (snapshot + label) as the site's regression set.
 *
 * The regression side ({@link runRegression}) replays a recipe against those
 * stored snapshots with zero AI cost — the check every M5 repair must pass
 * before activation so a patch can't silently regress other fields.
 */
@Injectable()
export class RecipeValidationService {
  private readonly logger = new Logger(RecipeValidationService.name);

  constructor(
    private readonly http: HttpService,
    private readonly config: ConfigService,
    private readonly recipeService: ExtractionRecipeService,
    private readonly aiService: AiService,
    private readonly aiUsageService: AiUsageService,
    private readonly storage: S3StorageService,
    @InjectRepository(SiteSampleEntity)
    private readonly sampleRepo: EntityRepository<SiteSampleEntity>,
  ) {}

  async validateRecipe(
    recipeId: number,
    opts: ValidateRecipeOptions = {},
  ): Promise<ValidationRunResult> {
    const entity = await this.recipeService.getByIdOrThrow(recipeId);
    const recipe = parseRecipe(entity.spec);
    const previousStatus = entity.status;
    if (entity.status === RecipeStatus.DRAFT) {
      entity.status = RecipeStatus.VALIDATING;
      await this.em().flush();
    }

    try {
      const result = await this.runValidation(entity, recipe, opts);

      entity.validation = result.meta;
      // Gate outcome moves drafts; an already-ACTIVE version only gets its
      // report recorded — demoting live M2 recipes is a human decision.
      if (
        previousStatus === RecipeStatus.DRAFT ||
        previousStatus === RecipeStatus.VALIDATING
      ) {
        entity.status = result.meta.gatePassed
          ? RecipeStatus.DRAFT
          : RecipeStatus.REJECTED;
      }
      await this.em().flush();
      return result;
    } catch (err) {
      if (entity.status === RecipeStatus.VALIDATING) {
        entity.status = previousStatus;
        await this.em().flush();
      }
      throw err;
    }
  }

  private async runValidation(
    entity: ExtractionRecipeEntity,
    recipe: Recipe,
    opts: ValidateRecipeOptions,
  ): Promise<ValidationRunResult> {
    const target = entity.target;
    const sampleSize = clamp(opts.sampleSize ?? DEFAULT_SAMPLE_SIZE, 1, 50);
    const model =
      opts.model ??
      this.config.get<string>('EXTRACTION_VALIDATION_MODEL') ??
      this.config.get<string>('OPENROUTER_DEFAULT_MODEL', DEFAULT_AI_MODEL);

    // 1. Sampling crawl — the recipe-side extraction, with every fetched
    // page's HTML kept so the labeler sees byte-identical input.
    const htmlByUrl = new Map<string, string>();
    const fetchClient = new CheerioFetchClient(this.http, this.config);
    const fetchOpts = {
      headers: recipe.http.headers,
      httpsAgent: recipe.http.insecureTls
        ? new Agent({ rejectUnauthorized: false })
        : undefined,
    };
    const executor = new RecipeExecutor(
      {
        fetch: async (url) => {
          const res = await fetchClient.fetch(url, fetchOpts);
          htmlByUrl.set(url, res.html);
          if (res.url) htmlByUrl.set(res.url, res.html);
          return res;
        },
      },
      recipe,
      {
        baseUrl: target.baseUrl,
        recipeVersion: entity.version,
        maxUrls: opts.maxUrls ?? DEFAULT_SAMPLING_MAX_URLS,
      },
    );
    const { items } = await executor.run();
    if (items.length === 0) {
      throw new CodedBadRequestException(
        'extraction.validation.no_items',
        `Recipe ${entity.id} extracted no items in the sampling crawl — nothing to validate`,
        { recipeId: entity.id },
      );
    }

    // 2. Deterministic sample spread across the catalog.
    const sampled = sampleEvenly(
      [...items].sort((a, b) => a.sourceUrl.localeCompare(b.sourceUrl)),
      sampleSize,
    );

    // 3. Label each sampled page; compare recipe item vs label.
    const fieldSet = comparableRecipeFields(recipe);
    const comparator = new ValidationComparator(
      fieldSet.fields,
      fieldSet.variantFields,
      fieldSet.skipped,
    );
    const totals = { inputTokens: 0, outputTokens: 0, costUsd: 0 };
    const labeled: { item: RawCrawlItem; truth: GroundTruthExtraction }[] = [];
    let labelFailures = 0;

    for (const item of sampled) {
      const html = htmlByUrl.get(item.sourceUrl);
      if (!html) {
        labelFailures += 1;
        this.logger.warn(`No cached HTML for sampled page ${item.sourceUrl}`);
        continue;
      }
      try {
        const result = await this.labelWithRetry(model, item.sourceUrl, html);
        totals.inputTokens += result.inputTokens;
        totals.outputTokens += result.outputTokens;
        totals.costUsd += result.costUsd;
        comparator.addPage(item.data, result.data);
        labeled.push({ item, truth: result.data });
      } catch (err) {
        labelFailures += 1;
        this.logger.warn(
          `Ground-truth labeling failed for ${item.sourceUrl}: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      }
    }
    if (labeled.length === 0) {
      throw new CodedBadRequestException(
        'extraction.validation.labeling_failed',
        `Ground-truth labeling failed on all ${sampled.length} sampled page(s) (model ${model})`,
        { count: sampled.length, model },
      );
    }

    await this.aiUsageService.create({
      model,
      ...totals,
      type: AiUsageType.VALIDATION,
      refId: `recipe:${entity.id}`,
    });

    // 4. Persist the labeled sample as the site's regression set.
    for (const { item, truth } of labeled) {
      await this.upsertSample(entity, item, truth, model, htmlByUrl);
    }
    await this.em().flush();

    // 5. Score against the E1-3 gate.
    const report = comparator.report();
    const meta: RecipeValidationMeta = {
      sampleSize: labeled.length,
      perFieldAccuracy: report.perFieldAccuracy,
      gatePassed: report.gatePassed,
      perFieldDetail: report.perFieldDetail as Record<string, unknown>,
      gateFailures: report.gateFailures,
      skippedFields: report.skippedFields,
      labelFailures,
      model,
      costUsd: round(totals.costUsd),
      validatedAt: new Date().toISOString(),
    };
    this.logger.log(
      `Recipe ${entity.id} (target ${target.id}) validated: gate ${
        report.gatePassed ? 'PASSED' : 'FAILED'
      } over ${labeled.length} sample(s), $${meta.costUsd}`,
    );
    return {
      recipeId: entity.id,
      targetId: target.id,
      meta,
      report,
      sampleUrls: labeled.map(({ item }) => item.sourceUrl),
    };
  }

  /**
   * Replay a recipe version against the target's stored regression set —
   * snapshots in, extraction out, compared to the stored labels. No AI cost;
   * this is the pre-activation check for M5 repairs.
   */
  async runRegression(recipeId: number): Promise<RegressionRunResult> {
    const entity = await this.recipeService.getByIdOrThrow(recipeId);
    const recipe = parseRecipe(entity.spec);
    const samples = await this.sampleRepo.find({ target: entity.target.id });
    if (samples.length === 0) {
      throw new CodedNotFoundException(
        'extraction.validation.no_regression_set',
        `Target ${entity.target.id} has no regression set — run validation first`,
        { targetId: entity.target.id },
      );
    }

    const skipped: { url: string; reason: string }[] = [];
    const htmlByUrl = new Map<
      string,
      { html: string; sample: SiteSampleEntity }
    >();
    for (const sample of samples) {
      if (!sample.snapshotRef) {
        skipped.push({ url: sample.url, reason: 'no snapshot stored' });
        continue;
      }
      try {
        const res = await firstValueFrom(
          this.http.request<string>({
            method: 'get',
            url: sample.snapshotRef,
            responseType: 'text',
            timeout: 15_000,
          }),
        );
        htmlByUrl.set(normalizeUrl(sample.url), { html: res.data, sample });
      } catch (err) {
        skipped.push({
          url: sample.url,
          reason: `snapshot fetch failed: ${
            err instanceof Error ? err.message : String(err)
          }`,
        });
      }
    }
    if (htmlByUrl.size === 0) {
      throw new CodedBadRequestException(
        'extraction.validation.no_regression_snapshot',
        `No regression snapshot was reachable for target ${entity.target.id}`,
        { targetId: entity.target.id },
      );
    }

    // Replay: the stored snapshots become the recipe's entrypoints; the
    // fetcher serves them from memory so the run touches no live site.
    const replayRecipe: Recipe = {
      ...recipe,
      entrypoints: [...htmlByUrl.entries()].map(([url, { sample }]) => ({
        url,
        pageType: sample.pageType,
      })),
      politeness: { crawlDelayMs: 0 },
    };
    const executor = new RecipeExecutor(
      {
        fetch: async (url) => {
          const hit = htmlByUrl.get(normalizeUrl(url));
          if (!hit) throw new Error(`No snapshot for ${url}`);
          // Served from the final URL it was sampled at, so trailing-slash
          // and canonical forms resolve links and identities as they did live.
          return { html: hit.html, status: 200, url: hit.sample.url };
        },
      },
      replayRecipe,
      {
        baseUrl: entity.target.baseUrl,
        recipeVersion: entity.version,
        maxUrls: htmlByUrl.size,
      },
    );
    const { items } = await executor.run();
    const itemByUrl = new Map(
      items.map((item) => [normalizeUrl(item.sourceUrl), item]),
    );

    const fieldSet = comparableRecipeFields(recipe);
    const comparator = new ValidationComparator(
      fieldSet.fields,
      fieldSet.variantFields,
      fieldSet.skipped,
    );
    for (const [url, { sample }] of htmlByUrl) {
      const item = itemByUrl.get(url);
      // A snapshot the recipe can no longer extract counts against every
      // labeled field — that's exactly the regression being guarded against.
      comparator.addPage(item?.data ?? {}, sample.labeledExtraction);
    }

    return {
      recipeId: entity.id,
      targetId: entity.target.id,
      report: comparator.report(),
      replayed: htmlByUrl.size,
      skipped,
    };
  }

  /**
   * One ground-truth labeling call. `completeStructured` already retries
   * *invalid output*; this wraps it against *transport* failures (stale
   * keep-alive sockets to the gateway die mid-request now and then) with a
   * short backoff so one flaky connection doesn't cost a sample.
   */
  private async labelWithRetry(
    model: string,
    sourceUrl: string,
    html: string,
    attempts = 3,
  ) {
    let lastError: unknown;
    for (let attempt = 1; attempt <= attempts; attempt++) {
      try {
        return await this.aiService.completeStructured({
          model,
          schema: GROUND_TRUTH_JSON_SCHEMA,
          schemaName: 'tour_ground_truth',
          validate: parseGroundTruth,
          systemPrompt: GROUND_TRUTH_SYSTEM_PROMPT,
          messages: [
            {
              role: 'user',
              content: buildGroundTruthUserMessage(
                sourceUrl,
                trimHtmlForLlm(html),
              ),
            },
          ],
        });
      } catch (err) {
        lastError = err;
        if (attempt < attempts) {
          this.logger.warn(
            `Labeling attempt ${attempt}/${attempts} failed for ${sourceUrl}: ${
              err instanceof Error ? err.message : String(err)
            }; retrying`,
          );
          await new Promise((resolve) => setTimeout(resolve, 2000 * attempt));
        }
      }
    }
    throw lastError;
  }

  /** Regression set for a recipe's target (labels only, snapshots by ref). */
  async listSamples(recipeId: number): Promise<SiteSampleEntity[]> {
    const entity = await this.recipeService.getByIdOrThrow(recipeId);
    return this.sampleRepo.find(
      { target: entity.target.id },
      { orderBy: { url: 'asc' } },
    );
  }

  private async upsertSample(
    entity: ExtractionRecipeEntity,
    item: RawCrawlItem,
    truth: GroundTruthExtraction,
    model: string,
    htmlByUrl: Map<string, string>,
  ): Promise<void> {
    const snapshotRef = await this.uploadSnapshot(
      entity.target.id,
      item.sourceUrl,
      htmlByUrl.get(item.sourceUrl),
    );
    const pageType =
      ((item.raw as Record<string, unknown>)?.pageType as string) ?? 'detail';

    let sample = await this.sampleRepo.findOne({
      target: entity.target.id,
      url: item.sourceUrl,
    });
    if (!sample) {
      sample = this.sampleRepo.create({
        target: entity.target,
        url: item.sourceUrl,
        pageType,
        labeledExtraction: truth,
      });
      this.em().persist(sample);
    }
    sample.pageType = pageType;
    sample.labeledExtraction = truth;
    sample.labeledAt = new Date();
    sample.model = model;
    sample.recipeVersion = entity.version;
    if (snapshotRef) sample.snapshotRef = snapshotRef;
  }

  /** Regression snapshots are kept forever (§7); a failed upload degrades the
   *  sample to label-only rather than failing the whole validation run. */
  private async uploadSnapshot(
    targetId: number,
    url: string,
    html: string | undefined,
  ): Promise<string | undefined> {
    if (!html) return undefined;
    try {
      const name = `${createHash('sha1')
        .update(url)
        .digest('hex')
        .slice(0, 16)}.html`;
      return await this.storage.uploadBuffer(
        Buffer.from(html, 'utf8'),
        name,
        'text/html; charset=utf-8',
        `${SNAPSHOT_FOLDER}/${targetId}`,
      );
    } catch (err) {
      this.logger.warn(
        `Snapshot upload failed for ${url}: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
      return undefined;
    }
  }

  private em() {
    return this.sampleRepo.getEntityManager();
  }
}

/** Same URL normalization the executor's visited-set applies. */
function normalizeUrl(raw: string): string {
  try {
    const url = new URL(raw);
    url.hash = '';
    if (url.pathname.length > 1 && url.pathname.endsWith('/')) {
      url.pathname = url.pathname.slice(0, -1);
    }
    return url.toString();
  } catch {
    return raw;
  }
}

function sampleEvenly<T>(items: T[], count: number): T[] {
  if (items.length <= count) return items;
  const sampled: T[] = [];
  for (let i = 0; i < count; i++) {
    sampled.push(items[Math.floor((i * items.length) / count)]);
  }
  return sampled;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function round(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}
