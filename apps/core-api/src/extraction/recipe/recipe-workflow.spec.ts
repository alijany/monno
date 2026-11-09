import { HttpService } from '@nestjs/axios';
import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { CrawlTargetStatus } from 'src/crawler/crawler.constants';
import { RawCrawlItem } from 'src/crawler/providers/crawler-provider.interface';
import { RecipeCrawlerProvider } from '../executor/recipe-crawler.provider';
import { ReferenceSite, serveReferenceSite } from '../testing/reference-site';
import { GroundTruthExtraction } from '../validation/ground-truth.schema';
import { SiteSampleEntity } from '../validation/site-sample.entity';
import { RecipeValidationService } from '../validation/validation.service';
import { ExtractionRecipeEntity, RecipeStatus } from './recipe.entity';
import { ExtractionRecipeService } from './recipe.service';

/**
 * The recipe lifecycle around the foreign reference source, with isolated
 * in-memory state: refusal of an invalid spec, draft validation against
 * supplied labels (no AI call), zero-cost regression replay of the stored
 * snapshots, and activation/rollback deciding which version a crawl runs.
 * No real agency recipe is created, activated or crawled.
 */

/** Hand-written labels for the three trip pages, as printed on them. */
const LABELS: Record<string, GroundTruthExtraction> = {
  '/en/holidays/lisbon-city-break/': label({
    title: 'Lisbon City Break',
    destination: 'Lisbon, Portugal',
    nights: 4,
    departureDateText: '14 September 2026',
    priceText: '$1,234.56',
  }),
  '/en/trips/dubai-desert-safari/': label({
    title: 'Dubai Desert Safari',
    destination: 'Dubai, United Arab Emirates',
    nights: 3,
    departureDateText: '29 February 2027',
    priceText: 'AED 7,450',
    variants: [
      {
        hotelName: 'Desert Palm Resort',
        roomBasis: 'Deluxe King',
        priceText: 'AED 7,450',
      },
      {
        hotelName: 'Desert Palm Resort',
        roomBasis: 'Pool Villa',
        priceText: 'AED 9,980',
      },
    ],
  }),
  '/en/holidays/reykjavik-aurora/': label({
    title: 'Reykjavik Northern Lights',
    destination: 'Reykjavik, Iceland',
    nights: 5,
    departureDateText: '3 December 2026',
    priceText: '€1.890,00',
  }),
};

function label(over: Partial<GroundTruthExtraction>): GroundTruthExtraction {
  return {
    title: null,
    destination: null,
    origin: null,
    nights: null,
    hotelName: null,
    hotelStars: null,
    departureDateText: null,
    returnDateText: null,
    priceText: null,
    capacityStatus: 'available',
    variants: [],
    ...over,
  };
}

describe('recipe workflow on the foreign reference source', () => {
  let site: ReferenceSite;
  beforeAll(async () => (site = await serveReferenceSite('foreign-english')));
  afterAll(() => site.close());

  function build() {
    const http = new HttpService(axios.create());
    const config = new ConfigService({ CHEERIO_HTTP_RETRY_DELAY_MS: '1' });

    const target = {
      id: 10,
      name: 'Northwind Holidays',
      baseUrl: site.origin,
      status: CrawlTargetStatus.NOT_CONFIGURED,
    };
    // Another target's live recipe, which nothing below may disturb.
    const otherTarget = { id: 11, status: CrawlTargetStatus.READY };
    const recipes: ExtractionRecipeEntity[] = [
      Object.assign(new ExtractionRecipeEntity(), {
        id: 1,
        target: otherTarget,
        version: 4,
        status: RecipeStatus.ACTIVE,
        spec: {},
      }),
    ];
    let nextId = 2;
    const matches = (recipe: ExtractionRecipeEntity, where: any) =>
      (where.id === undefined || recipe.id === where.id) &&
      (where.target === undefined || recipe.target.id === where.target) &&
      (where.status === undefined || recipe.status === where.status);
    const recipeRepository = {
      find: async (where: any, opts: { limit?: number } = {}) =>
        recipes
          .filter((recipe) => matches(recipe, where))
          .sort((a, b) => b.version - a.version)
          .slice(0, opts.limit),
      findOne: async (where: any) =>
        recipes.find((recipe) => matches(recipe, where)) ?? null,
      create: (data: Partial<ExtractionRecipeEntity>) =>
        Object.assign(new ExtractionRecipeEntity(), data),
      getEntityManager: () => ({
        persistAndFlush: async (recipe: ExtractionRecipeEntity) => {
          recipe.id = nextId++;
          recipes.push(recipe);
        },
        flush: async () => undefined,
      }),
    };
    const recipeService = new ExtractionRecipeService(
      recipeRepository as never,
      {
        getByIdOrThrow: async (id: number) => {
          if (id !== target.id) throw new Error(`no target ${id}`);
          return target;
        },
      } as never,
    );

    const samples: SiteSampleEntity[] = [];
    const sampleRepository = {
      find: async (where: { target: number }) =>
        samples.filter((sample) => sample.target.id === where.target),
      findOne: async (where: { target: number; url: string }) =>
        samples.find(
          (sample) =>
            sample.target.id === where.target && sample.url === where.url,
        ) ?? null,
      create: (data: Partial<SiteSampleEntity>) =>
        Object.assign(new SiteSampleEntity(), data),
      getEntityManager: () => ({
        persist: (sample: SiteSampleEntity) => samples.push(sample),
        flush: async () => undefined,
      }),
    };
    // Snapshots go to "object storage" served by the same loopback server,
    // under a path no recipe link can reach.
    const storage = {
      uploadBuffer: jest.fn(
        async (bytes: Buffer, name: string, _mime: string, folder: string) => {
          const path = `/__snapshots/${folder}/${name}`;
          site.override(path, bytes.toString('utf8'));
          return `${site.origin}${path}`;
        },
      ),
    };
    const ai = {
      completeStructured: jest.fn(
        async ({ messages }: { messages: { content: string }[] }) => {
          const url = messages[0].content.match(/^Page URL: (\S+)/)![1];
          return {
            data: LABELS[new URL(url).pathname],
            inputTokens: 0,
            outputTokens: 0,
            costUsd: 0,
          };
        },
      ),
    };
    const validation = new RecipeValidationService(
      http,
      config,
      recipeService,
      ai as never,
      { create: jest.fn(async () => undefined) } as never,
      storage as never,
      sampleRepository as never,
    );
    const provider = new RecipeCrawlerProvider(http, config, recipeService);
    const crawl = () =>
      provider.crawl({ targetId: target.id, jobId: 1, baseUrl: site.origin });

    return {
      target,
      recipes,
      samples,
      recipeService,
      validation,
      ai,
      crawl,
    };
  }

  const versionOf = (items: RawCrawlItem[]) => [
    ...new Set(
      items.map(
        (item) => (item.raw as { recipeVersion: number }).recipeVersion,
      ),
    ),
  ];

  it('refuses an invalid spec and stores nothing', async () => {
    const { recipeService, recipes } = build();
    const invalid = site.recipe() as any;
    delete invalid.pageTypes.listing.navigate[0].to;
    invalid.pageTypes.trip.fields.priceAmount.rules[0].transform = [
      'parseMoney',
    ];

    const refusal = await recipeService
      .createDraft(10, invalid)
      .catch((error: unknown) => error);

    expect(refusal).toBeInstanceOf(BadRequestException);
    const body = (refusal as BadRequestException).getResponse() as {
      code: string;
      issues: { path: string }[];
    };
    expect(body.code).toBe('extraction.recipe.invalid_spec');
    expect(body.issues.map((issue) => issue.path)).toEqual(
      expect.arrayContaining([
        'pageTypes.listing.navigate.0',
        'pageTypes.trip.fields.priceAmount.rules.0.transform.0',
      ]),
    );
    expect(recipes).toHaveLength(1);
  });

  it('validates drafts, replays snapshots, and runs exactly the active version', async () => {
    const { target, recipes, samples, recipeService, validation, ai, crawl } =
      build();
    const corpus = site.recipe() as any;
    const improved = site.recipe() as any;
    improved.pageTypes.trip.fields.priceBasis = {
      rules: [{ const: 'per_person' }],
    };
    const broken = site.recipe() as any;
    broken.pageTypes.trip.fields.priceAmount.rules = [
      { selector: '.trip-cost .amount', transform: ['parsePrice'] },
    ];

    const v1 = await recipeService.createDraft(10, corpus);
    const v2 = await recipeService.createDraft(10, improved);
    const v3 = await recipeService.createDraft(10, broken);
    expect([v1.version, v2.version, v3.version]).toEqual([1, 2, 3]);

    // Draft validation: the labeled sample becomes the regression set.
    const passed = await validation.validateRecipe(v1.id);
    expect(passed.meta.gatePassed).toBe(true);
    expect(v1.status).toBe(RecipeStatus.DRAFT);
    expect(ai.completeStructured).toHaveBeenCalledTimes(3);
    expect(samples.map((sample) => sample.url).sort()).toEqual([
      `${site.origin}/en/holidays/lisbon-city-break/`,
      `${site.origin}/en/holidays/reykjavik-aurora/`,
      `${site.origin}/en/trips/dubai-desert-safari/`,
    ]);

    const rejected = await validation.validateRecipe(v3.id);
    expect(rejected.meta.gatePassed).toBe(false);
    expect(rejected.meta.gateFailures).toEqual([
      expect.stringMatching(/^priceAmount /),
    ]);
    expect(v3.status).toBe(RecipeStatus.REJECTED);

    // Regression replays stored snapshots only — no live page is read. The
    // Reykjavik identity needs the canonical trailing slash, so it only
    // passes when replay serves each snapshot at its sampled final URL.
    site.hits.length = 0;
    const good = await validation.runRegression(v2.id);
    const bad = await validation.runRegression(v3.id);
    expect(site.hits.every((hit) => hit.startsWith('/__snapshots/'))).toBe(
      true,
    );
    expect(good).toMatchObject({ replayed: 3, skipped: [] });
    expect(good.report.gatePassed).toBe(true);
    expect(good.report.perFieldAccuracy.title).toBe(1);
    expect(bad.report.gatePassed).toBe(false);
    expect(ai.completeStructured).toHaveBeenCalledTimes(6);

    // Nothing runs before an activation.
    await expect(crawl()).rejects.toThrow(/no active extraction recipe/);

    await recipeService.activate(v1.id);
    expect(target.status).toBe(CrawlTargetStatus.READY);
    expect(versionOf(await crawl())).toEqual([1]);

    await recipeService.activate(v2.id);
    expect([v1.status, v2.status]).toEqual([
      RecipeStatus.RETIRED,
      RecipeStatus.ACTIVE,
    ]);
    const onV2 = await crawl();
    expect(versionOf(onV2)).toEqual([2]);
    expect(onV2.every((item) => item.data?.priceBasis === 'per_person')).toBe(
      true,
    );

    // Rollback is the same flip backwards.
    await recipeService.activate(v1.id);
    expect([v1.status, v2.status, v3.status]).toEqual([
      RecipeStatus.ACTIVE,
      RecipeStatus.RETIRED,
      RecipeStatus.REJECTED,
    ]);
    const onV1 = await crawl();
    expect(versionOf(onV1)).toEqual([1]);
    expect(onV1.some((item) => 'priceBasis' in (item.data ?? {}))).toBe(false);

    // The other target's live version was never touched.
    expect(recipes[0].status).toBe(RecipeStatus.ACTIVE);
  });
});
