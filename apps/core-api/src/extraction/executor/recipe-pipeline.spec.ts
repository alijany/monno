import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { AgencyChannelType } from 'src/agency/agency.constants';
import {
  CrawlFailureClass,
  CrawlIncompleteReason,
  CrawlRunHealthReport,
} from 'src/crawler/jobs/crawl-health.types';
import { CheerioFetchClient } from 'src/crawler/providers/cheerio/cheerio-fetch.helper';
import { RawCrawlItem } from 'src/crawler/providers/crawler-provider.interface';
import { LocationResolutionStatus } from 'src/locations/locations.resolver.service';
import { TourSourceStatus } from 'src/tour/tour.constants';
import { TourDepartureEntity } from 'src/tour/tour-departure.entity';
import { TourEntity } from 'src/tour/tour.entity';
import { TourImageMirrorService } from 'src/tour/tour.image-mirror.service';
import { TourSink } from 'src/tour/tour.sink';
import { TourVariantEntity } from 'src/tour/tour-variant.entity';
import {
  ReferenceSite,
  respond,
  serveReferenceSite,
} from '../testing/reference-site';
import { RecipeCrawlerProvider } from './recipe-crawler.provider';

/**
 * The registered agency-site path end to end, against the reference corpus
 * served over loopback HTTP: active recipe -> provider -> real fetch client
 * (redirects, retries, timeouts) -> executor/transforms -> health -> sink.
 *
 * Expected items are literals read off the corpus pages by hand. Nothing here
 * is evidence about a live site; see `testing/reference-corpus/README.md`.
 */

/** Short timeouts and backoff so failure paths run in milliseconds. */
function httpStack() {
  return {
    http: new HttpService(axios.create()),
    config: new ConfigService({
      CHEERIO_HTTP_TIMEOUT_MS: '300',
      CHEERIO_HTTP_MAX_RETRIES: '2',
      CHEERIO_HTTP_RETRY_DELAY_MS: '1',
    }),
  };
}

interface CrawlOutcome {
  items: RawCrawlItem[];
  health: CrawlRunHealthReport;
  error?: Error;
}

async function crawl(
  site: ReferenceSite,
  opts: {
    spec?: Record<string, unknown>;
    params?: Record<string, unknown>;
  } = {},
): Promise<CrawlOutcome> {
  const { http, config } = httpStack();
  const recipes = {
    getActiveForTarget: async () => ({
      version: 1,
      spec: opts.spec ?? site.recipe(),
    }),
  };
  const provider = new RecipeCrawlerProvider(http, config, recipes as never);
  let health: CrawlRunHealthReport | undefined;
  try {
    const items = await provider.crawl({
      targetId: 9,
      jobId: 1,
      baseUrl: site.origin,
      params: opts.params,
      reportHealth: (report) => (health = report),
    });
    return { items, health: health! };
  } catch (error) {
    return { items: [], health: health!, error: error as Error };
  }
}

const ids = (items: RawCrawlItem[]) => items.map((item) => item.externalId);
const failureClasses = (health: CrawlRunHealthReport) =>
  health.failures.map((failure) => failure.class);

describe('agency-site pipeline on the reference corpus', () => {
  let iranian: ReferenceSite;
  let foreign: ReferenceSite;

  beforeAll(async () => {
    [iranian, foreign] = await Promise.all([
      serveReferenceSite('iranian-persian'),
      serveReferenceSite('foreign-english'),
    ]);
  });
  afterAll(() => Promise.all([iranian.close(), foreign.close()]));
  beforeEach(() => {
    iranian.reset();
    foreign.reset();
  });

  describe('Iranian Persian-language source', () => {
    it('yields the reviewed items through a complete traversal', async () => {
      const { items, health } = await crawl(iranian);
      const o = iranian.origin;

      expect(items).toEqual([
        {
          externalId: 'kish-4',
          // The canonical URL the redirect landed on, not the link's target.
          sourceUrl: `${o}/tour/kish-4/`,
          data: {
            title: 'تور کیش ۴ شب',
            destination: 'کیش',
            nights: 4,
            departureDate: '2026-07-14T00:00:00.000Z',
            departureDateRaw: '۱۴۰۵/۰۴/۲۳',
            priceAmount: 21_500_000,
            priceCurrency: 'IRT',
            capacityStatus: 'available',
            images: [
              `${o}/tour/kish-4/images/beach.jpg`,
              `${o}/media/shared/kish-map.jpg`,
            ],
            variants: [
              {
                hotelName: 'هتل ترنج',
                roomBasis: 'دو تخته',
                priceAmount: 21_500_000,
                priceCurrency: 'IRT',
                capacityStatus: 'available',
                sortOrder: 0,
              },
              {
                hotelName: 'هتل داریوش',
                roomBasis: 'دو تخته',
                priceAmount: 25_000_000,
                priceCurrency: 'IRT',
                capacityStatus: 'filled',
                sortOrder: 1,
              },
            ],
          },
          raw: { pageType: 'tour', recipeVersion: 1 },
        },
        {
          externalId: 'mashhad-3',
          sourceUrl: `${o}/tour/mashhad-3`,
          data: {
            title: 'تور مشهد ۳ شب',
            destination: 'مشهد',
            nights: 3,
            // 30 Esfand 1404 does not exist: no departureDate, raw text kept.
            departureDateRaw: '۱۴۰۴/۱۲/۳۰',
            // JSON-LD fallback, in rial as the page states it.
            priceAmount: 125_000_000,
            priceCurrency: 'IRR',
            capacityStatus: 'available',
          },
          raw: { pageType: 'tour', recipeVersion: 1 },
        },
        {
          externalId: 'istanbul-5',
          sourceUrl: `${o}/tour/istanbul-5`,
          data: {
            title: 'تور استانبول ۵ شب',
            destination: 'استانبول',
            nights: 5,
            departureDate: '2026-08-23T00:00:00.000Z',
            departureDateRaw: '1405-06-01',
            // A price range: no single amount, so none is invented.
            priceCurrency: 'IRT',
            capacityStatus: 'filled',
          },
          raw: { pageType: 'tour', recipeVersion: 1 },
        },
      ]);

      expect(health.traversal).toEqual({ complete: true, reasons: [] });
      expect(health.pages).toEqual({
        fetched: 5,
        failed: 0,
        byPageType: { listing: 2, tour: 3 },
      });
      expect(health.failures).toEqual([]);
      expect(health.fields?.priceAmount).toMatchObject({
        attempted: 3,
        filled: 2,
        transformFailed: 1,
      });
      expect(health.fields?.departureDate).toMatchObject({
        attempted: 3,
        filled: 2,
        transformFailed: 1,
      });
    });

    it('fetches each page once despite duplicates, fragments and a wrap-around pager', async () => {
      await crawl(iranian);

      expect(iranian.hitCount('/tours')).toBe(1);
      expect(iranian.hitCount('/tour/kish-4')).toBe(1);
      expect(iranian.hitCount('/tour/kish-4/')).toBe(1);
      expect(iranian.hitCount('/tour/mashhad-3')).toBe(1);
      expect(iranian.hits).toHaveLength(6);
    });
  });

  describe('foreign English-language source', () => {
    it('yields the reviewed items through canonical redirects', async () => {
      const { items, health } = await crawl(foreign);
      const o = foreign.origin;

      expect(items).toEqual([
        {
          externalId: 'LIS-0914',
          sourceUrl: `${o}/en/holidays/lisbon-city-break/`,
          data: {
            title: 'Lisbon City Break',
            destination: 'Lisbon, Portugal',
            nights: 4,
            departureDate: '2026-09-14T00:00:00.000Z',
            departureDateRaw: '14 September 2026',
            priceAmount: 1234.56,
            priceCurrency: 'USD',
            capacityStatus: 'available',
            images: [`${o}/en/holidays/lisbon-city-break/photos/tram.jpg`],
          },
          raw: { pageType: 'trip', recipeVersion: 1 },
        },
        {
          externalId: 'DXB-0207',
          // Moved: the item lives at the page it was served from.
          sourceUrl: `${o}/en/trips/dubai-desert-safari/`,
          data: {
            title: 'Dubai Desert Safari',
            destination: 'Dubai, United Arab Emirates',
            nights: 3,
            // 29 February 2027 does not exist.
            departureDateRaw: '29 February 2027',
            priceAmount: 7450,
            priceCurrency: 'AED',
            capacityStatus: 'available',
            images: [`${o}/en/trips/dubai-desert-safari/gallery/dunes.jpg`],
            variants: [
              {
                hotelName: 'Desert Palm Resort',
                roomBasis: 'Deluxe King',
                priceAmount: 7450,
                priceCurrency: 'AED',
                capacityStatus: 'available',
                sortOrder: 0,
              },
              {
                hotelName: 'Desert Palm Resort',
                roomBasis: 'Pool Villa',
                priceAmount: 9980,
                priceCurrency: 'AED',
                capacityStatus: 'filled',
                sortOrder: 1,
              },
            ],
          },
          raw: { pageType: 'trip', recipeVersion: 1 },
        },
        {
          // No trip code; the URL fallback only matches the canonical form.
          externalId: 'reykjavik-aurora',
          sourceUrl: `${o}/en/holidays/reykjavik-aurora/`,
          data: {
            title: 'Reykjavik Northern Lights',
            destination: 'Reykjavik, Iceland',
            nights: 5,
            departureDate: '2026-12-03T00:00:00.000Z',
            departureDateRaw: '3 December 2026',
            // `€1.890,00` is a convention parsePrice does not guess at.
            priceCurrency: 'EUR',
            capacityStatus: 'available',
          },
          raw: { pageType: 'trip', recipeVersion: 1 },
        },
      ]);

      expect(health.traversal).toEqual({ complete: true, reasons: [] });
      expect(health.pages).toEqual({
        fetched: 5,
        failed: 0,
        byPageType: { listing: 2, trip: 3 },
      });
      expect(health.failures).toEqual([]);
      // Every page was asked for once without its slash and once with it.
      expect(foreign.hitCount('/en/holidays')).toBe(1);
      expect(foreign.hitCount('/en/holidays/page/2/')).toBe(1);
      expect(foreign.hitCount('/en/holidays/lisbon-city-break')).toBe(1);
      expect(foreign.hits).toHaveLength(10);
    });
  });

  describe('fetch client', () => {
    it('reports the final URL of redirected HTML and binary reads', async () => {
      const { http, config } = httpStack();
      const client = new CheerioFetchClient(http, config);
      foreign.override(
        '/img/old.jpg',
        respond.redirect('/en/trips/dubai-desert-safari/gallery/dunes.jpg'),
      );

      const page = await client.fetch(
        `${foreign.origin}/en/holidays/dubai-desert-safari`,
      );
      const image = await client.fetchBytes(
        `${foreign.origin}/img/old.jpg`,
        1024,
      );

      expect(page.url).toBe(`${foreign.origin}/en/trips/dubai-desert-safari/`);
      expect(image.url).toBe(
        `${foreign.origin}/en/trips/dubai-desert-safari/gallery/dunes.jpg`,
      );
      expect(image.bytes.toString()).toBe('dubai dunes');
    });
  });

  describe('truthful partial failure', () => {
    it('records a 403 once, without retrying, as a blocked page', async () => {
      iranian.override('/tour/mashhad-3', respond.status(403));

      const { items, health } = await crawl(iranian);

      expect(ids(items)).toEqual(['kish-4', 'istanbul-5']);
      expect(iranian.hitCount('/tour/mashhad-3')).toBe(1);
      expect(health.failures).toEqual([
        expect.objectContaining({
          class: CrawlFailureClass.FETCH_BLOCKED,
          url: `${iranian.origin}/tour/mashhad-3`,
        }),
      ]);
      expect(health.traversal).toEqual({
        complete: false,
        reasons: [CrawlIncompleteReason.PAGE_FAILED],
      });
    });

    it('retries a 429 to exhaustion and still calls it blocked', async () => {
      iranian.override('/tour/mashhad-3', respond.status(429));

      const { health } = await crawl(iranian);

      expect(iranian.hitCount('/tour/mashhad-3')).toBe(3);
      expect(failureClasses(health)).toEqual([CrawlFailureClass.FETCH_BLOCKED]);
      expect(health.traversal.complete).toBe(false);
    });

    it('recovers from a transient 5xx within the page retries', async () => {
      iranian.override(
        '/tour/mashhad-3',
        respond.failFirst(1, 503, (res) => {
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(iranian.page('mashhad-3.html'));
        }),
      );

      const { items, health } = await crawl(iranian);

      expect(iranian.hitCount('/tour/mashhad-3')).toBe(2);
      expect(ids(items)).toEqual(['kish-4', 'mashhad-3', 'istanbul-5']);
      expect(health.traversal).toEqual({ complete: true, reasons: [] });
    });

    it('times a silent server out, retries, then records a fetch failure', async () => {
      iranian.override('/tour/istanbul-5', respond.hang());

      const { items, health } = await crawl(iranian);

      expect(iranian.hitCount('/tour/istanbul-5')).toBe(3);
      expect(ids(items)).toEqual(['kish-4', 'mashhad-3']);
      expect(failureClasses(health)).toEqual([CrawlFailureClass.FETCH_FAILED]);
      expect(health.traversal.reasons).toEqual([
        CrawlIncompleteReason.PAGE_FAILED,
      ]);
    });

    it('loses a failed listing page as incompleteness, not as removals', async () => {
      iranian.override('/tours?page=2', respond.status(404));

      const { items, health } = await crawl(iranian);

      expect(ids(items)).toEqual(['kish-4', 'mashhad-3']);
      expect(iranian.hitCount('/tours?page=2')).toBe(1);
      expect(health.traversal).toEqual({
        complete: false,
        reasons: [CrawlIncompleteReason.PAGE_FAILED],
      });
    });

    it('refuses to read a page that redirected to another site', async () => {
      iranian.override(
        '/tour/mashhad-3',
        respond.redirect(`${foreign.origin}/en/holidays/`),
      );

      const { items, health } = await crawl(iranian);

      expect(ids(items)).toEqual(['kish-4', 'istanbul-5']);
      expect(health.failures).toEqual([
        expect.objectContaining({
          class: CrawlFailureClass.FETCH_FAILED,
          url: `${iranian.origin}/tour/mashhad-3`,
          evidence: `redirected off-site to ${foreign.origin}/en/holidays/`,
        }),
      ]);
      expect(health.traversal.reasons).toEqual([
        CrawlIncompleteReason.PAGE_FAILED,
      ]);
      // The redirect itself was followed; nothing linked from it was.
      expect(foreign.hits).toEqual(['/en/holidays/']);
    });

    it('stops at the run URL budget and says so', async () => {
      const { items, health } = await crawl(iranian, {
        params: { maxUrls: 3 },
      });

      expect(ids(items)).toEqual(['kish-4', 'mashhad-3']);
      expect(health.traversal).toEqual({
        complete: false,
        reasons: [CrawlIncompleteReason.LIMIT_TRUNCATED],
      });
    });

    it('throws when no page could be fetched, after reporting health', async () => {
      iranian.override('/tours', respond.status(500));

      const { error, health } = await crawl(iranian);

      expect(error?.message).toMatch(/fetched no pages/);
      expect(iranian.hitCount('/tours')).toBe(3);
      expect(health.pages).toMatchObject({ fetched: 0, failed: 1 });
      expect(failureClasses(health)).toEqual([CrawlFailureClass.FETCH_FAILED]);
    });

    it('tells an empty catalogue from a broken recipe and a broken network', async () => {
      const emptyListing =
        '<html><body><ul class="tour-list"></ul></body></html>';
      iranian.override('/tours', emptyListing);

      const strict = await crawl(iranian);
      const tolerant = iranian.recipe() as any;
      tolerant.pageTypes.listing.navigate[0].optional = true;
      const empty = await crawl(iranian, { spec: tolerant });

      // A required link that is gone is a recipe/site mismatch...
      expect(strict.items).toEqual([]);
      expect(failureClasses(strict.health)).toEqual([
        CrawlFailureClass.NAV_BROKEN,
      ]);
      expect(strict.health.traversal.reasons).toEqual([
        CrawlIncompleteReason.NAVIGATION_BROKEN,
      ]);
      // ...while a recipe that allows no tours reads a complete empty source.
      expect(empty.items).toEqual([]);
      expect(empty.health.failures).toEqual([]);
      expect(empty.health.traversal).toEqual({ complete: true, reasons: [] });
    });
  });

  describe('into the tour sink', () => {
    /**
     * Just enough persistence for the sink's own queries, interpreted here so
     * what is asserted is what the sink asked for. Ids are assigned on flush,
     * as the database would.
     */
    function memoryStore() {
      const tours: TourEntity[] = [];
      const variants: TourVariantEntity[] = [];
      const departures: TourDepartureEntity[] = [];
      const changes: { job: { id: number }; tour: TourEntity; kind: string }[] =
        [];
      const pending: Record<string, unknown>[] = [];
      let nextId = 100;

      const em = {
        persist: (entity: Record<string, unknown>) => pending.push(entity),
        flush: async () => {
          for (const entity of pending.splice(0)) {
            if ('kind' in entity) changes.push(entity as never);
            else if ('variantKey' in entity) {
              entity.id ??= nextId++;
              variants.push(entity as never);
            } else if (entity instanceof TourDepartureEntity) {
              entity.id ??= nextId++;
              departures.push(entity);
            } else {
              entity.id ??= nextId++;
              tours.push(entity as never);
            }
          }
        },
      };
      const tourRepository = {
        count: async (where: { agency: number }) =>
          tours.filter((tour) => tour.agency.id === where.agency).length,
        findOne: async (where: {
          agency: number;
          channel: string;
          externalId: string;
        }) =>
          tours.find(
            (tour) =>
              tour.agency.id === where.agency &&
              tour.channel === where.channel &&
              tour.externalId === where.externalId,
          ) ?? null,
        find: async (where: any) =>
          tours.filter(
            (tour) =>
              tour.sourceChannel?.id === where.sourceChannel &&
              tour.sourceStatus !== where.sourceStatus.$ne &&
              !(where.id?.$nin ?? []).includes(tour.id),
          ),
        create: (data: Partial<TourEntity>) =>
          Object.assign(new TourEntity(), data),
        getEntityManager: () => em,
      };
      const variantRepository = {
        find: async (where: { tour: number }) =>
          variants.filter((variant) => variant.tour.id === where.tour),
        create: (data: Partial<TourVariantEntity>) =>
          Object.assign(new TourVariantEntity(), data),
      };
      const departureRepository = {
        find: async (where: { tour: number }) =>
          departures.filter((departure) => departure.tour.id === where.tour),
        create: (data: Partial<TourDepartureEntity>) =>
          Object.assign(new TourDepartureEntity(), data),
      };
      const changeRepository = {
        find: async (where: { job: number }) =>
          changes.filter((change) => change.job.id === where.job),
        create: (data: Record<string, unknown>) => ({ ...data }),
      };
      return {
        tours,
        variants,
        departures,
        tourRepository,
        variantRepository,
        departureRepository,
        changeRepository,
      };
    }

    const iranianChannel = {
      id: 5,
      type: AgencyChannelType.WEBSITE,
      optIn: true,
      contentLanguage: 'fa',
      crawlTarget: 9,
      agency: { id: 3 },
    };
    const foreignChannel = {
      id: 6,
      type: AgencyChannelType.WEBSITE,
      optIn: true,
      contentLanguage: 'en',
      crawlTarget: 10,
      agency: { id: 7 },
    };

    function buildSink(store: ReturnType<typeof memoryStore>) {
      const { http, config } = httpStack();
      const assets = {
        storeBytes: jest.fn(
          async (bytes: Buffer, _mime: string, agencyId: number) =>
            `https://storage.test/agency-${agencyId}/${bytes.toString()}`,
        ),
        discard: jest.fn(async () => undefined),
      };
      const sink = new TourSink(
        store.tourRepository as never,
        store.variantRepository as never,
        store.changeRepository as never,
        {
          findOne: async (where: { crawlTarget: number }) =>
            [iranianChannel, foreignChannel].find(
              (channel) => channel.crawlTarget === where.crawlTarget,
            ) ?? null,
        } as never,
        {
          resolve: async () => ({ status: LocationResolutionStatus.UNMATCHED }),
        } as never,
        new TourImageMirrorService(http, config, assets as never),
        { notifyOwner: jest.fn(async () => undefined) } as never,
        { matchOptions: jest.fn(async () => undefined) } as never,
        { currentRates: async () => new Map() } as never,
        store.departureRepository as never,
      );
      let job = 0;
      const run = async (
        site: ReferenceSite,
        targetId: number,
        opts?: Parameters<typeof crawl>[1],
      ) => {
        const { items, health } = await crawl(site, opts);
        job += 1;
        const result = await sink.consume(items, {
          target: { id: targetId, name: 'reference' },
          job: { id: job },
          health,
        } as never);
        return { result, health };
      };
      return { run, assets };
    }

    const tourOf = (store: ReturnType<typeof memoryStore>, id: string) =>
      store.tours.find(
        (tour) => tour.externalId === id && tour.agency.id !== 99,
      )!;
    const variantsOf = (
      store: ReturnType<typeof memoryStore>,
      tour: TourEntity,
    ) => store.variants.filter((variant) => variant.tour === tour);
    const departuresOf = (
      store: ReturnType<typeof memoryStore>,
      tour: TourEntity,
    ) => store.departures.filter((departure) => departure.tour === tour);

    it('persists the Iranian source and keeps agency-owned facts through later runs', async () => {
      const store = memoryStore();
      // Another agency selling a tour under the same site id.
      const foreignAgencyTour = Object.assign(new TourEntity(), {
        id: 1,
        agency: { id: 99 },
        channel: AgencyChannelType.WEBSITE,
        externalId: 'kish-4',
        title: 'other agency',
        sourceStatus: TourSourceStatus.ACTIVE,
      });
      store.tours.push(foreignAgencyTour);
      const { run } = buildSink(store);
      const o = iranian.origin;

      const first = await run(iranian, 9);

      expect(first.result).toMatchObject({ created: 3, updated: 0 });
      const kish = tourOf(store, 'kish-4');
      const mashhad = tourOf(store, 'mashhad-3');
      const istanbul = tourOf(store, 'istanbul-5');
      for (const tour of [kish, mashhad, istanbul]) {
        expect(tour.agency).toBe(iranianChannel.agency);
        expect(tour.sourceChannel).toBe(iranianChannel);
        expect(tour.contentLanguage).toBe('fa');
      }
      expect(kish).toMatchObject({
        sourceUrl: `${o}/tour/kish-4/`,
        priceAmount: 21_500_000,
        priceToAmount: 25_000_000,
        priceCurrency: 'IRT',
        nights: 4,
        departureDate: new Date('2026-07-14T00:00:00.000Z'),
        images: [
          'https://storage.test/agency-3/kish beach photo',
          'https://storage.test/agency-3/kish map',
        ],
      });
      expect(kish.imageSources?.map((entry) => entry.source)).toEqual([
        `${o}/tour/kish-4/images/beach.jpg`,
        `${o}/media/shared/kish-map.jpg`,
      ]);
      expect(mashhad).toMatchObject({
        priceAmount: 125_000_000,
        priceCurrency: 'IRR',
        departureDateRaw: '۱۴۰۴/۱۲/۳۰',
      });
      expect(mashhad.departureDate).toBeUndefined();
      expect(istanbul.priceAmount).toBeUndefined();
      expect(istanbul).toMatchObject({
        priceCurrency: 'IRT',
        departureDate: new Date('2026-08-23T00:00:00.000Z'),
      });
      // One row each: a date, or the undated one that keeps the page's text.
      const [kishDate] = departuresOf(store, kish);
      expect(departuresOf(store, kish)).toHaveLength(1);
      expect(kishDate.soldOut).toBe(false);
      expect(departuresOf(store, mashhad)).toMatchObject([
        { departureDate: null, departureDateRaw: '۱۴۰۴/۱۲/۳۰' },
      ]);
      expect(departuresOf(store, istanbul)).toMatchObject([
        { departureDate: istanbul.departureDate, soldOut: true },
      ]);
      const firstVariants = variantsOf(store, kish);
      expect(
        firstVariants.map((variant) => [
          variant.hotelName,
          variant.priceAmount,
          variant.soldOut,
        ]),
      ).toEqual([
        ['هتل ترنج', 21_500_000, false],
        ['هتل داریوش', 25_000_000, true],
      ]);

      // The agency confirms Kish is sold out from its panel.
      kishDate.soldOut = true;
      kishDate.soldOutConfirmedAt = new Date('2026-11-01T08:00:00.000Z');

      // Next run: Mashhad is blocked, Kish adds an image that 404s and
      // raises one option's price.
      iranian.override('/tour/mashhad-3', respond.status(403));
      iranian.override(
        '/tour/kish-4/',
        iranian
          .page('kish-4.html')
          .replace(
            '<img src="images/beach.jpg"',
            '<img src="images/sunset.jpg"><img src="images/beach.jpg"',
          )
          .replace(
            '<td class="price">۲۱٬۵۰۰٬۰۰۰',
            '<td class="price">۲۲٬۰۰۰٬۰۰۰',
          ),
      );
      const second = await run(iranian, 9);

      expect(second.health.traversal.complete).toBe(false);
      expect(second.result).toMatchObject({ candidateRemoved: 0, removed: 0 });
      expect(mashhad.sourceStatus).toBe(TourSourceStatus.ACTIVE);
      expect(departuresOf(store, kish)).toEqual([kishDate]);
      expect(kishDate.soldOut).toBe(true);
      // The new image failed, so the whole previous gallery stands.
      expect(kish.images).toEqual([
        'https://storage.test/agency-3/kish beach photo',
        'https://storage.test/agency-3/kish map',
      ]);
      expect(second.result.fieldHealth?.['images.mirror']).toMatchObject({
        transformFailed: 1,
      });
      // Same option rows, updated in place.
      expect(variantsOf(store, kish)).toEqual(firstVariants);
      expect(firstVariants[0].priceAmount).toBe(22_000_000);
      expect(kish.priceAmount).toBe(22_000_000);

      // Istanbul leaves the listing: two complete misses retire it...
      iranian.reset();
      iranian.override(
        '/tours?page=2',
        iranian
          .page('listing-2.html')
          .replace(
            '<li><a class="tour-link" href="/tour/istanbul-5">تور استانبول</a></li>',
            '',
          ),
      );
      const third = await run(iranian, 9);
      expect(third.health.traversal.complete).toBe(true);
      expect(istanbul.sourceStatus).toBe(TourSourceStatus.CANDIDATE_REMOVED);
      await run(iranian, 9);
      expect(istanbul.sourceStatus).toBe(TourSourceStatus.REMOVED);

      // ...and its return restores it.
      iranian.reset();
      const fifth = await run(iranian, 9);
      expect(fifth.result.reactivated).toBe(1);
      expect(istanbul.sourceStatus).toBe(TourSourceStatus.ACTIVE);

      expect(foreignAgencyTour).toMatchObject({
        title: 'other agency',
        sourceStatus: TourSourceStatus.ACTIVE,
      });
    });

    it('persists the foreign source in its own units, never a truncated amount', async () => {
      const store = memoryStore();
      // Stored by an earlier run at a price the site no longer states.
      const lisbonBefore = Object.assign(new TourEntity(), {
        id: 2,
        agency: foreignChannel.agency,
        sourceChannel: foreignChannel,
        channel: AgencyChannelType.WEBSITE,
        externalId: 'LIS-0914',
        title: 'Lisbon City Break',
        priceAmount: 1199,
        priceCurrency: 'USD',
        sourceStatus: TourSourceStatus.ACTIVE,
      });
      // The Iranian channel's tour: outside this channel's reconciliation.
      const iranianTour = Object.assign(new TourEntity(), {
        id: 3,
        agency: iranianChannel.agency,
        sourceChannel: iranianChannel,
        channel: AgencyChannelType.WEBSITE,
        externalId: 'kish-4',
        sourceStatus: TourSourceStatus.ACTIVE,
      });
      store.tours.push(lisbonBefore, iranianTour);
      const { run } = buildSink(store);

      const { result, health } = await run(foreign, 10);

      expect(health.traversal.complete).toBe(true);
      expect(result).toMatchObject({ created: 2, updated: 1 });
      // $1,234.56 cannot be held by a whole-unit column: explicit unknown,
      // and the stale 1199 is cleared rather than left looking current.
      expect(lisbonBefore.priceAmount).toBeNull();
      expect(lisbonBefore.priceCurrency).toBe('USD');
      expect(lisbonBefore.images).toEqual([
        'https://storage.test/agency-7/lisbon tram',
      ]);
      const dubai = tourOf(store, 'DXB-0207');
      expect(dubai).toMatchObject({
        agency: foreignChannel.agency,
        sourceChannel: foreignChannel,
        contentLanguage: 'en',
        priceAmount: 7450,
        priceToAmount: 9980,
        priceCurrency: 'AED',
        departureDateRaw: '29 February 2027',
      });
      expect(dubai.departureDate).toBeUndefined();
      expect(
        variantsOf(store, dubai).map((variant) => [
          variant.roomBasis,
          variant.priceAmount,
          variant.priceCurrency,
          variant.soldOut,
        ]),
      ).toEqual([
        ['Deluxe King', 7450, 'AED', false],
        ['Pool Villa', 9980, 'AED', true],
      ]);
      const reykjavik = tourOf(store, 'reykjavik-aurora');
      expect(reykjavik.priceAmount).toBeUndefined();
      expect(reykjavik).toMatchObject({
        priceCurrency: 'EUR',
        departureDate: new Date('2026-12-03T00:00:00.000Z'),
      });
      expect(iranianTour.sourceStatus).toBe(TourSourceStatus.ACTIVE);
    });
  });
});
