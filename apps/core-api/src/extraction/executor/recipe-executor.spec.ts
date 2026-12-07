import { parseRecipe } from '../recipe/recipe.schema';
import { CrawlIncompleteReason } from 'src/crawler/jobs/crawl-health.types';
import { RecipeExecutor, RecipePageFetcher } from './recipe-executor';

/**
 * Traversal completeness — the one thing only this layer can answer, and the
 * gate `TourSink` retires tours on. Each case below is a run that *returns
 * items* while having seen less than the whole site: exactly the shape that
 * would otherwise be mistaken for "these tours are gone".
 */
describe('RecipeExecutor traversal completeness', () => {
  const listing = (hrefs: string[], nextHref?: string) =>
    `<html><body><ul class="tours">${hrefs
      .map((h) => `<li><a class="tour" href="${h}">t</a></li>`)
      .join('')}</ul>${
      nextHref ? `<a class="next" href="${nextHref}">next</a>` : ''
    }</body></html>`;

  const detail = (id: string, title = 'Kish 3 nights') =>
    `<html><body><h1 class="title">${title}</h1>` +
    `<span class="sku">${id}</span></body></html>`;

  function recipe(over: { maxUrls?: number; maxDepth?: number } = {}) {
    return parseRecipe({
      engineVersion: 1,
      engine: 'http',
      entrypoints: [{ url: '/tours', pageType: 'listing' }],
      limits: { maxDepth: over.maxDepth ?? 2, maxUrls: over.maxUrls ?? 20 },
      politeness: { crawlDelayMs: 0 },
      pageTypes: {
        listing: {
          detect: [{ selector: 'ul.tours', min: 1 }],
          navigate: [
            {
              id: 'to-detail',
              op: 'follow',
              selector: 'a.tour',
              to: 'detail',
              maxPages: 1,
            },
            {
              id: 'next-page',
              op: 'paginate',
              selector: 'a.next',
              maxPages: 1,
              optional: true,
            },
          ],
        },
        detail: {
          detect: [{ selector: 'h1.title', min: 1 }],
          navigate: [],
          identity: [{ strategy: 'selector', selector: '.sku' }],
          fields: {
            title: { rules: [{ selector: 'h1.title' }], type: 'string' },
          },
        },
      },
    });
  }

  /** Serves the given pages; anything else throws like a real 404 fetch. */
  function fetcher(pages: Record<string, string>): RecipePageFetcher {
    return {
      fetch: async (url: string) => {
        const html = pages[new URL(url).pathname];
        if (html === undefined) throw new Error(`404 ${url}`);
        return { html, status: 200, url };
      },
    };
  }

  async function run(
    pages: Record<string, string>,
    over: { maxUrls?: number; maxDepth?: number } = {},
  ) {
    return new RecipeExecutor(fetcher(pages), recipe(over), {
      baseUrl: 'https://agency.example/tours',
    }).run();
  }

  it('reports a complete traversal when every queued page was read', async () => {
    const { items, health } = await run({
      '/tours': listing(['/tours/a', '/tours/b']),
      '/tours/a': detail('a'),
      '/tours/b': detail('b'),
    });

    expect(items.map((i) => i.externalId)).toEqual(['a', 'b']);
    expect(health.traversal).toEqual({ complete: true, reasons: [] });
  });

  it('is incomplete when the URL budget leaves pages queued', async () => {
    const { items, health } = await run(
      {
        '/tours': listing(['/tours/a', '/tours/b']),
        '/tours/a': detail('a'),
        '/tours/b': detail('b'),
      },
      { maxUrls: 2 },
    );

    expect(items.map((i) => i.externalId)).toEqual(['a']);
    expect(health.traversal.complete).toBe(false);
    expect(health.traversal.reasons).toContain(
      CrawlIncompleteReason.LIMIT_TRUNCATED,
    );
  });

  it('is incomplete when depth stops links it did match', async () => {
    const { health } = await run(
      {
        '/tours': listing(['/tours/a']),
        '/tours/a': detail('a'),
      },
      { maxDepth: 0 },
    );

    expect(health.traversal.reasons).toContain(
      CrawlIncompleteReason.LIMIT_TRUNCATED,
    );
  });

  it('is incomplete when a paginate rule stops at its page cap', async () => {
    // Every page of this listing advertises a next page, so the `maxPages: 1`
    // cap refuses one the site was still offering.
    const { health } = await run({
      '/tours': listing(['/tours/a'], '/tours?page=2'),
      '/tours/a': detail('a'),
    });

    expect(health.traversal).toEqual({
      complete: false,
      reasons: [CrawlIncompleteReason.LIMIT_TRUNCATED],
    });
  });

  it('is incomplete when a page could not be fetched', async () => {
    const { items, health } = await run({
      '/tours': listing(['/tours/a', '/tours/gone']),
      '/tours/a': detail('a'),
    });

    expect(items.map((i) => i.externalId)).toEqual(['a']);
    expect(health.traversal.reasons).toContain(
      CrawlIncompleteReason.PAGE_FAILED,
    );
  });

  it('is incomplete when a page fails its page-type detect', async () => {
    const { health } = await run({
      '/tours': listing(['/tours/a']),
      '/tours/a': '<html><body>maintenance</body></html>',
    });

    expect(health.traversal.reasons).toContain(
      CrawlIncompleteReason.PAGE_FAILED,
    );
  });

  it('is incomplete when the follow rule matched nothing at all', async () => {
    const { health } = await run({ '/tours': listing([]) });

    expect(health.traversal.reasons).toContain(
      CrawlIncompleteReason.NAVIGATION_BROKEN,
    );
  });

  it('is incomplete when an item carried no stable identity', async () => {
    const { items, health } = await run({
      '/tours': listing(['/tours/a', '/tours/b']),
      '/tours/a': detail('a'),
      // Reachable and parsed, but no `.sku` — nothing to match a stored row by.
      '/tours/b': '<html><body><h1 class="title">Kish</h1></body></html>',
    });

    expect(items.map((i) => i.externalId)).toEqual(['a']);
    expect(health.traversal.reasons).toContain(
      CrawlIncompleteReason.IDENTITY_REJECTED,
    );
  });

  it('stays complete when only a field was missing', async () => {
    const { items, health } = await run({
      '/tours': listing(['/tours/a']),
      // Title selector matches nothing; the field is optional, so the item
      // still carries its identity and the page was still read.
      '/tours/a':
        '<html><body><h1 class="title"></h1>' +
        '<span class="sku">a</span></body></html>',
    });

    expect(items).toHaveLength(1);
    expect(health.traversal).toEqual({ complete: true, reasons: [] });
  });
});

describe('RecipeExecutor departures group', () => {
  // The shape of a date picker the page repeats for mobile and desktop, with
  // the date on the card itself and a year-less return day inside it.
  const card = (date: string, back: string) =>
    `<a class="date-card" data-date="${date}"><span>badge</span><span><span>x</span></span><span>
       <span> ${back} </span> <span>آذر</span></span></a>`;
  const page = `<h1>Bali</h1>
    <section class="mobile">${card('1405-09-21', '29')}${card(
    '1405-09-14',
    '22',
  )}</section>
    <section class="desktop">${card('1405-09-21', '29')}${card(
    'soon',
    '1',
  )}</section>`;

  const spec = (fields: Record<string, unknown>) => ({
    engineVersion: 1,
    engine: 'http',
    entrypoints: [{ url: '/tour/bali', pageType: 'detail' }],
    pageTypes: {
      detail: {
        detect: [{ selector: 'h1' }],
        identity: [{ strategy: 'url-pattern', pattern: '/tour/([^/]+)' }],
        fields: { title: { rules: [{ selector: 'h1' }] } },
        departures: { scope: '.date-card[data-date]', fields },
      },
    },
    politeness: { crawlDelayMs: 0 },
  });

  it('emits each parsed date once, read off the scope node itself', async () => {
    const { items, health } = await new RecipeExecutor(
      {
        fetch: async (url: string) => ({ html: page, status: 200, url }),
      },
      parseRecipe(
        spec({
          departureDate: {
            rules: [
              {
                selector: '[data-date]',
                attr: 'data-date',
                transform: ['parseDate:jalali'],
              },
            ],
          },
          returnDateRaw: {
            rules: [{ selector: '> span:last-child', transform: ['trim'] }],
          },
        }),
      ),
      { baseUrl: 'https://agency.test' },
    ).run();

    expect(items[0].data?.departures).toEqual([
      {
        departureDate: '2026-12-12T00:00:00.000Z',
        returnDateRaw: '29 آذر',
        sortOrder: 0,
      },
      {
        departureDate: '2026-12-05T00:00:00.000Z',
        returnDateRaw: '22 آذر',
        sortOrder: 1,
      },
    ]);
    // The unparseable card counts against the date's fill rate.
    expect(health.fields?.['departures.departureDate']).toMatchObject({
      attempted: 4,
      filled: 3,
    });
  });

  it('refuses a departures group that could never emit a date', () => {
    expect(() =>
      parseRecipe(spec({ returnDateRaw: { rules: [{ selector: 'span' }] } })),
    ).toThrow('departureDate');
  });
});
