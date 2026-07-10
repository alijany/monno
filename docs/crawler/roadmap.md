# Roadmap

Recommended implementation path beyond the shipped foundation. Each phase is independently
shippable and builds on the extension points already in place. Items are ordered by
dependency, not calendar.

## Foundation ✅ (this boilerplate)

- Crawler module architecture + core abstractions (`CrawlerProvider`, `CrawlerAuthProvider`,
  `BrowserGateway`, `CrawlResultSink`), fully domain-agnostic — no concrete site provider
  ships by default, and there's no job-type/item-count concept baked into the engine (that
  was a leftover from an earlier real-estate-specific prototype); shape run parameters
  however your provider needs via the free-form `params` bag.
- Bull-backed job queue + worker, with per-target status and scheduling
  (`CrawlScheduleEntity` + `@nestjs/schedule`, full admin dashboard control: CRUD +
  enable/disable/run-now, cron presets, politeness delay).
- Camoufox stealth-browser sidecar integration (`CamofoxBrowserGateway`): tabs, navigation,
  accessibility snapshots, screenshots, cookie import, session destruction, health
  monitoring, typed errors with retry/backoff. The shipped `camofox` compose service builds a
  **GeoIP-patched custom image** (`comuafox/`) so the browser fingerprint matches the real
  exit IP instead of a hard-coded US locale.
- Interactive OTP auth state machine + dashboard UI (phone → code → session), plus
  non-interactive **session persistence** (`ctx.saveSession`) and a hard **session reset**
  (`resetSession`, `POST .../auth/reset`) for stuck/blocked profiles. See
  [authentication-lifecycle.md](./architecture/authentication-lifecycle.md#session-persistence--reset).
- **Debug mode**: any job can run with `params.debug = true` to get a step-by-step trace
  (`CrawlDebugRecorder`) with screenshots uploaded to object storage, inspectable from the
  dashboard's job list. See
  [crawler-lifecycle.md](./architecture/crawler-lifecycle.md#debug-mode).
- **Resource metrics & capacity model**: continuous CPU/RAM sampling (`ResourceMetricsService`),
  optional cAdvisor integration for true browser-container cgroup stats, per-job resource
  accounting, and a live dashboard panel. See
  [scaling-strategy.md](./architecture/scaling-strategy.md#resource-metrics--capacity-model).
- Documentation under `/docs`.

## Next — Your first domain module

> **In this project** the first domain module is the tour engine: an `agency-site` recipe
> executor provider + tour sink, designed in
> [`docs/engine/e1-extraction-engine.md`](../engine/e1-extraction-engine.md). Note it needs
> one engine-core change — many targets sharing one `siteKey` (drop the unique constraint
> on `CrawlTargetEntity.siteKey`).

Nothing crawls anything until a domain module exists. See
[adding-a-website-integration.md](./developer/adding-a-website-integration.md):

1. Define your entity + `CrawlResultSink`.
2. Implement a `CrawlerProvider` (+ `CrawlerAuthProvider` if the site needs login) per site,
   calling `ctx.recordStep()` at meaningful points so debug mode works out of the box.
3. Register with the engine (`<domain>.registration.ts`) and seed a default target
   (`*.bootstrap.service.ts`).
4. Add a dashboard route for your domain's results if the generic target/job list isn't
   enough.

## AI extraction & enrichment

- Add an extraction stage that feeds accessibility **snapshots** (or debug screenshots) to an
  LLM to (a) extract structured fields without hand-written selectors and (b) enrich records
  (categorization, summaries, quality/anomaly flags). See
  [extraction-pipelines.md](./developer/extraction-pipelines.md).
- Use the latest Claude models for extraction; cache aggressively; keep the raw payload so
  enrichment can be re-run offline.

## Multi-site & verticals

- Onboard additional sites as new providers (no core changes) per
  [adding-a-website-integration.md](./developer/adding-a-website-integration.md).
- Each new vertical gets its own entity + sink rather than overloading a shared table.
- Scale the browser fleet + proxy rotation; add queue-depth/success-rate observability on top
  of the per-job resource stats and metrics panel that already ship — see
  [scaling-strategy.md](./architecture/scaling-strategy.md).

## Cross-cutting backlog

- Review/moderation workflow on collected records (approve/reject, dedupe across targets).
- Metrics/alerting on crawl failures and accessibility changes.
- Tests once the test harness is stabilized (currently `lint` is the loop; see root
  `CLAUDE.md`).
