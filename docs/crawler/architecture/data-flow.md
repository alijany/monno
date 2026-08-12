# Data Flow

How a page on a target site becomes a typed, queryable record — the seam a domain module
implements on top of the generic engine.

```mermaid
flowchart TD
    A[Source Site] -->|"provider.crawl(ctx)"| B["RawCrawlItem\n───────────────────────\nexternalId · sourceUrl\ndata: opaque, provider-defined bag\nraw: untouched source payload"]
    B -->|"sink.consume(items)"| C["Your domain entity\n───────────────────────\nPostgres — UNIQUE(target, externalId)"]
    C -->|"GET /your-domain/...?filters"| D["/dashboard/your-domain"]
```

## Stage 1 — Raw extraction (provider)

`RawCrawlItem` (`crawler/providers/crawler-provider.interface.ts`) is intentionally minimal
and domain-agnostic:

- `externalId` + the target is the **natural key** — it must be stable per item so re-crawls
  upsert instead of duplicating.
- `data` is a free-form bag interpreted only by your sink; put whatever raw/loosely-typed
  fields the site gives you here.
- `raw` keeps the untouched source payload (or an accessibility snapshot), so records can be
  re-processed later if your parsing/normalization improves.

## Stage 2 — Persistence (your `CrawlResultSink`)

Implement `CrawlResultSink.consume(items, { target, job })`
(`crawler/sink/crawl-sink.interface.ts`): for each raw item, parse `data` into your entity's
typed columns and upsert on `(target, externalId)`:
- exists → `em.assign` the new values (and the producing `job`) → flush, `updated`
- new → create → flush, `created`

Return `{ created, updated, skipped }` — the processor merges this with `found` into the
job's persisted `stats`.

This is also the natural seam for a **normalization/enrichment pipeline**: parse units and
locale-specific formatting, or add an AI-extraction stage that fills gaps from `raw` before
persisting. See [extraction-pipelines.md](../developer/extraction-pipelines.md).

## Stage 3 — Display (dashboard)

Add a search endpoint on your domain module (pagination + whatever filters make sense for
your entity) and a route under `apps/pwa/src/app/[locale]/dashboard/<your-domain>/`, rendering results
with the shared `DataView` + pagination components — the same pattern the crawler dashboard
itself uses.

## Debug trace (separate from domain data)

Debug-mode runs produce a second, engine-owned data path that doesn't touch your domain at
all: `CrawlDebugStep[]` on the job entity, populated by `CrawlDebugRecorder` from a provider's
`ctx.recordStep()` calls. See [crawler-lifecycle.md](./crawler-lifecycle.md#debug-mode).
