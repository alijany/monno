# Extending Extraction Pipelines

Once a provider hands the engine `RawCrawlItem[]`, your `CrawlResultSink` decides how to turn
`data`/`raw` into a typed, persistable record. For anything beyond a trivial field mapping,
it helps to define a small pipeline interface rather than growing one giant method.

## A minimal pipeline interface

```ts
interface ExtractionPipeline<TOut> {
  extract(raw: RawCrawlItem, ctx?: ExtractionContext): Promise<TOut> | TOut;
}
```

Implement one per domain (e.g. `NormalizationService implements ExtractionPipeline<NormalizedProduct>`)
and call it from your sink before upserting.

## What a normalization stage typically does

- Converts locale-specific digits/units into typed columns (e.g. Persian/Arabic digits via a
  shared `normalizeNumbers`-style util, or `"$1,234"` → `1234`).
- Pulls structured fields out of loosely-typed strings in `data`.
- Keeps the original `data`/`raw` payload alongside the normalized fields so records can be
  re-processed later without re-crawling.

## Adding a stage (recommended pattern)

Compose stages in the sink rather than growing one giant method. For example, an AI
enrichment stage:

```ts
@Injectable()
export class AiEnrichmentService implements ExtractionPipeline<NormalizedProduct> {
  async extract(raw, ctx) {
    const base = this.normalization.extract(raw);
    if (base.price == null /* or missing category, etc. */) {
      // call an LLM with raw.raw or a page snapshot to fill gaps
    }
    return base;
  }
}
```

Then swap which pipeline the sink injects, or chain them. Keep each stage:
- **pure-ish** (input → output, no hidden side effects),
- **null-safe** (sources are messy), and
- **idempotent** (re-running on stored `raw` yields the same result).

## Multiple verticals

Each vertical should get its own entity + `ExtractionPipeline<T>` + sink rather than
overloading one wide table — `RawCrawlItem.data` is intentionally untyped so different
domains can shape it however they need.

## Future: AI-powered extraction

The Camoufox gateway returns **accessibility snapshots** (small, ~90% smaller than HTML)
with stable element refs — a strong input for an LLM extractor. A provider can skip
hand-written selectors entirely: snapshot → LLM → `RawCrawlItem`, then your normalization
stage applies. Debug-mode screenshots (see
[crawler-lifecycle.md](../architecture/crawler-lifecycle.md#debug-mode)) are a useful input
for the same kind of vision-based extraction or troubleshooting.
