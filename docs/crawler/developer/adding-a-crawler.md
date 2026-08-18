# Adding a Crawler (Provider)

A "crawler" is a `CrawlerProvider` implementation for one site. Providers live in **your
domain module**, not in the generic engine. This guide adds a provider to an **existing**
domain. (A brand-new website end-to-end — target seed, dashboard, env — is in
[adding-a-website-integration.md](./adding-a-website-integration.md); a brand-new *vertical*
additionally needs its own entity + `CrawlResultSink`.)

## 1. Implement `CrawlerProvider`

If the site is public and server-side rendered (no login, no JS needed to see the listing
HTML), extend `CheerioCrawlerProvider` instead of implementing the interface directly — see
[cheerio-crawler-provider.md](./cheerio-crawler-provider.md). It's a lighter alternative to the
browser-driven pattern below, handling fetch/retry, pagination, and debug steps for you.

Otherwise, create `apps/core-api/src/<domain>/providers/<site>/<site>.crawler.provider.ts`:

```ts
@Injectable()
export class AcmeCrawlerProvider implements CrawlerProvider {
  readonly metadata: ProviderMetadata = {
    siteKey: 'acme',
    displayName: 'Acme listings',
    requiresAuth: false,
  };

  constructor(
    @Inject(BROWSER_GATEWAY) private readonly browser: BrowserGateway, // if needed
    private readonly auth: AcmeAuthProvider,
  ) {}

  getAuthProvider(): CrawlerAuthProvider {
    return this.auth;
  }

  async crawl(ctx: CrawlContext): Promise<RawCrawlItem[]> {
    // 1. (if requiresAuth) use ctx.session
    // 2. fetch/snapshot listing pages from ctx.baseUrl, honoring ctx.params
    //    (queries, pagination, politeness delay, ...)
    // 3. (optional) leave debug breadcrumbs — see "Debug mode" below
    // 4. (optional) ctx.saveSession(...) to persist refreshed cookies/tokens
    // 5. map each item to a RawCrawlItem (stable externalId + a `data` bag)
    return [];
  }
}
```

**Rules of thumb**
- Keep providers free of NestJS HTTP/DB concerns — in, a `CrawlContext`; out,
  `RawCrawlItem[]`.
- `externalId` must be stable per item (it's half the upsert key).
- Put loose values in `data`; your sink's normalization step parses them. Keep the source
  payload in `raw`.
- Honor any pagination/count limits and politeness config you define in `ctx.params` — the
  engine doesn't impose one.

## 2. Add an auth provider (if `requiresAuth`)

See [authentication-providers.md](./authentication-providers.md). If the site needs no
login, set `requiresAuth: false`. If your provider instead manages its own non-interactive
session (e.g. warming a browser profile), call `ctx.saveSession()`/rely on `resetSession`
directly instead — see
[authentication-lifecycle.md](../architecture/authentication-lifecycle.md#session-persistence--reset).

## 3. Debug mode (optional but recommended)

If a provider drives a real browser (or does anything worth inspecting step-by-step), call
`ctx.recordStep?.()` at meaningful points — it's a no-op unless the job runs with
`debug: true`:

```ts
async crawl(ctx: CrawlContext): Promise<RawCrawlItem[]> {
  await ctx.recordStep?.({ name: 'open:listing', url: ctx.baseUrl });

  const tab = await this.browser.createTab({ sessionId: `target-${ctx.targetId}`, url: ctx.baseUrl });
  // ... navigate, click, scroll ...

  if (looksBlocked) {
    const screenshot = await this.browser.screenshot(tab.id);
    await ctx.recordStep?.({ name: 'blocked', level: 'warn', screenshot });
  }

  return items;
}
```

The engine (not the provider) uploads screenshots and persists the trace — see
[crawler-lifecycle.md](../architecture/crawler-lifecycle.md#debug-mode).

## 4. Register it

Providers are registered with the engine by the domain module, not imported by the engine.
Add the class to the domain module's `providers`, then register it in your
`<domain>.registration.ts` (which runs on `onModuleInit`):

```ts
for (const provider of [this.acme /* , ... */]) {
  this.providers.register(provider);
  this.sinks.register(provider.metadata.siteKey, this.sink); // reuse the domain sink
}
```

If your provider feeds a **different** domain, register its own `CrawlResultSink` for that
site key instead.

If the domain can decide that a target must not be read right now — consent withdrawn, the
account suspended, the address rejected — register a `CrawlGate` for the same site key
(`this.gates.register(provider.metadata.siteKey, this.gate)`). The engine asks it at enqueue
and again before the worker starts, so a stop lands on runs already in the queue. See
[overview.md](../architecture/overview.md#key-abstractions-the-extension-points).

## 5. Create a target row

Either add it to the domain's `*.bootstrap.service.ts` defaults or `POST /crawler/targets`
with a `siteKey` matching `metadata.siteKey`.

## 6. Verify

`pnpm --filter core-api build && pnpm --filter core-api lint`, start the API, enqueue a job
(`POST /crawler/targets/:id/jobs`) and confirm records appear via your domain's search
endpoint. Re-run with `params: { debug: true }` and confirm the job's `debug` trace populates.
