# Cheerio Crawler Provider (lightweight, no browser)

For public sites that already render their listing HTML server-side, driving a real browser
(`BrowserGateway`/Camoufox — see [browser-gateway-camofox.md](./browser-gateway-camofox.md)) is
unnecessary weight: no bot-detection to defeat, no JS to execute, no login session to keep
warm. `CheerioCrawlerProvider`
(`crawler/providers/cheerio/cheerio-crawler.provider.ts`) is an abstract base for exactly this
case: a plain HTTP GET (via the already-wired `axios`/`HttpModule`) parsed with
[cheerio](https://github.com/cheeriojs/cheerio).

It implements `CrawlerProvider` like any other provider (see
[adding-a-crawler.md](./adding-a-crawler.md)) — the engine, job queue, dashboard, and
`CrawlResultSink` seam are unaffected either way. Pick this base when a target is public and
SSR-rendered; implement `CrawlerProvider` directly (optionally driving `BrowserGateway`) when a
site needs JS rendering, a login session, or anti-bot evasion.

## What it handles for you

- **Fetching**, with the same retry/backoff shape as `CamofoxBrowserGateway`: network errors,
  429, 5xx, and timeouts are retried with exponential backoff; other 4xx fail fast.
- **Pagination**, in two modes: follow a "next page" link, or increment a page-number URL
  template — bounded by a max-pages ceiling.
- **Debug-mode breadcrumbs** via `ctx.recordStep()` — the same dashboard-visible tracing
  browser-based providers get, minus screenshots (there's no browser to screenshot).
- **A no-op auth provider** for `requiresAuth: false` targets, so a subclass doesn't need to
  hand-roll one.

## What a subclass implements

```ts
@Injectable()
export class AcmeCrawlerProvider extends CheerioCrawlerProvider {
  readonly metadata: ProviderMetadata = {
    siteKey: 'acme',
    displayName: 'Acme listings',
    requiresAuth: false,
  };

  constructor(http: HttpService, config: ConfigService, targets: CrawlTargetService) {
    super(http, config, targets);
  }

  protected getSiteConfig(raw: Record<string, unknown> | undefined): CheerioSiteConfig {
    if (!raw?.itemSelector) {
      throw new Error('acme target config is missing "itemSelector".');
    }
    return raw as CheerioSiteConfig;
  }

  protected parseListPage($: CheerioAPI, page: { config: CheerioSiteConfig }): RawCrawlItem[] {
    return $(page.config.itemSelector)
      .toArray()
      .map((el) => {
        const $el = $(el);
        return {
          externalId: $el.attr('data-id') ?? $el.find('a').attr('href') ?? '',
          sourceUrl: $el.find('a').attr('href'),
          data: {
            title: $el.find('.title').text().trim(),
            price: $el.find('.price').text().trim(),
          },
        };
      })
      .filter((item) => item.externalId);
  }
}
```

Only `metadata`, `getSiteConfig`, and `parseListPage` are required — the same effort level as
implementing `CrawlerProvider` directly, per `adding-a-crawler.md`.

## The site config shape (`CheerioSiteConfig`)

Persisted as-is into the existing free-form `CrawlTargetEntity.config` JSON column — no entity
change, no migration:

| Field | Meaning |
|---|---|
| `itemSelector` | CSS selector matching each list-item node on a listing page. |
| `headers` | Extra per-site request headers (e.g. `Accept-Language`, `Referer`). |
| `pagination.mode` | `'none'` (default) \| `'next-link'` \| `'page-param'`. |
| `pagination.nextSelector` | `'next-link'` mode — CSS selector for the next-page link's `href`. |
| `pagination.urlTemplate` | `'page-param'` mode — e.g. `https://acme.example/list?page={page}`. |
| `pagination.startPage` | `'page-param'` mode — first page number (default 1). |
| `pagination.maxPages` | Per-site ceiling on pages crawled per run. |

Field-level extraction (mapping selectors to your domain's fields) stays in `parseListPage` —
this config only describes *where the items are* and *how to page through them*.

## Politeness knobs (`ctx.params`, per run)

| Knob | Effect |
|---|---|
| `maxPages` | Run-level ceiling; the lower of this and `config.pagination.maxPages` wins. |
| `crawlDelayMs` | Sleep between page fetches. Already flows from `CrawlScheduleEntity.crawlDelayMs` via `CrawlScheduleService`, so a schedule's existing "politeness" field works unmodified for a cheerio target. |
| `debug` | Same existing toggle every provider honors. |

## Reliability

Fetches go through one client (`CheerioFetchClient`) that applies a timeout, transient-failure
retries with exponential backoff, and maps failures to a typed `CheerioFetchError` (`url`,
`status`, `transient`) — mirroring `CamofoxBrowserGateway`'s reliability handling. Tunables:

```
CHEERIO_HTTP_TIMEOUT_MS      per-request timeout (default 15000)
CHEERIO_HTTP_MAX_RETRIES     transient-failure retries (default 2)
CHEERIO_HTTP_RETRY_DELAY_MS  base backoff between retries (default 500)
CHEERIO_HTTP_USER_AGENT      request User-Agent header
```

## Error handling

- A page-1 fetch or parse failure (after retries) rethrows — the job fails, since nothing
  usable was produced.
- A later-page (page > 1) fetch or parse failure stops pagination and returns the items
  already collected — a best-effort partial result rather than discarding a mostly-successful
  crawl.
- An `itemSelector` matching zero nodes is not an error — it's treated as "no more results" and
  pagination stops cleanly. A bad selector and a genuinely empty page look identical; that's a
  config-authoring concern, not something the base class can distinguish.
- A misconfigured `pagination` (mode set but its companion selector/template missing) should be
  rejected in `getSiteConfig` before any fetch happens, so it fails fast instead of silently
  looping page 1.

## Debug-mode steps

| Step | When |
|---|---|
| `fetch:start` / `fetch:end` | Around each page request. |
| `fetch:error` | Fetch failed after retries. |
| `parse:page` | After `parseListPage` returns (item count). |
| `parse:error` | `parseListPage` threw. |
| `paginate:stop` | Loop exited (`no-next-link` \| `empty-page` \| `max-pages-reached`). |

## Registering

Exactly like any other provider — add the class to your domain module's `providers`, then
register it (and a `CrawlResultSink` for its `siteKey`) in the domain's
`*.registration.ts`. See [adding-a-crawler.md](./adding-a-crawler.md) steps 4–6.
