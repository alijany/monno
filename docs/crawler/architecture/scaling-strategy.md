# Scaling Strategy

How the foundation is meant to grow from zero providers to a multi-site platform. Most of
this is **future** work; this document records the intended direction so later phases don't
re-derive it.

## Concurrency & throughput

- **Queue-based already.** Jobs run on a Bull (`crawl-jobs`) queue backed by Redis, so work
  is decoupled from the request and survives restarts. Scaling out is "run more workers".
- **Per-target serialization.** A target moves to `RUNNING` while a job executes. For
  stricter guarantees use Bull job options (e.g. a per-target `jobId`/lock, or
  `limiter`/`concurrency` on the queue) to avoid two jobs hammering one site at once.
- **Rate limiting / politeness.** Add per-target crawl-delay + concurrency to
  `target.config` and honor it in providers (and/or queue `limiter`). Respect robots and
  site ToS.

## Browser fleet (Camoufox)

- The `BrowserGateway` is an HTTP client, so browser capacity scales independently of the
  API. Run N Camoufox sidecars behind a load balancer, or one per worker.
- **Proxies.** Camoufox supports residential/back-connect proxies via env
  (`PROXY_*`, `PROXY_STRATEGY=backconnect`). Rotate proxies per target/session to spread load
  and reduce blocking.
- **GeoIP fingerprint matching.** The shipped `camofox` compose service builds from
  `./comuafox` rather than the stock image — it patches Camoufox so GeoIP alignment is always
  on (derives locale/timezone/geolocation from the real exit IP). Without this, a non-US IP
  with no proxy gets a hard-coded US fingerprint, which bot detection flags immediately. See
  `comuafox/README.md`.
- **Sessions.** Camoufox can persist profiles/cookies; pair that with `CrawlSessionEntity`
  for durable logins, or with the `saveSession`/`resetSession` port for non-interactive
  sessions — see
  [authentication-lifecycle.md](./authentication-lifecycle.md#session-persistence--reset).

## Resource metrics & capacity model

- `ResourceMetricsService` (`crawler/metrics/`) continuously samples API-container cgroup
  CPU/RAM (`cgroup.reader.ts`) and Node process stats, plus the Camoufox `/health` tab/session
  counts, every `CRAWLER_METRICS_INTERVAL_MS` (default 5s). `GET /crawler/metrics` returns the
  latest snapshot + derived gauges (CPU cores, memory, per-tab overhead); `GET
  /crawler/metrics/history` returns the raw ring buffer for charting concurrency sweeps.
- **cAdvisor (optional).** Camoufox's own `/health` only reports its Node *sidecar* memory,
  not the child Firefox process that actually holds the per-tab cost. When `CADVISOR_BASE_URL`
  is set, `CadvisorClient` scrapes the Camoufox container's true cgroup CPU/RAM from cAdvisor,
  so per-tab overhead becomes a measured number instead of a tab-count estimate. A commented
  `cadvisor` service is included in `docker-compose.yml`.
- **Per-job accounting.** The processor opens a `beginJob()`/`endJob()` window around each
  crawl and persists the result onto `CrawlJobEntity.stats.resource` (wall time, API CPU-ms,
  peak memory/tabs, items/minute, CPU-seconds/item) — the "cost per crawl" half of the model,
  usable to reason about how many concurrent jobs a given host can sustain.
- The dashboard's `MetricsPanel` polls `GET /crawler/metrics` every 5s and renders the live
  gauges; values that need cAdvisor read "—" until it's configured.

## Multi-site

- Adding a site = a new `CrawlerProvider` + `CrawlerAuthProvider`, registered by `siteKey`.
  Nothing else changes. The registry resolves providers per target at job time.
- Targets, sessions, jobs are all target-scoped, so multiple sites coexist with no cross-talk.
- Each vertical should own its own entity + `CrawlResultSink` (the `RawCrawlItem.data` bag is
  intentionally untyped) rather than overloading one shared table across unrelated domains.

## Scheduling

- `CrawlScheduleEntity` + `CrawlScheduleService` already drive `@nestjs/schedule`'s
  `SchedulerRegistry` with per-target cron jobs, reusing `CrawlJobService.enqueue`. Full CRUD
  + enable/disable/run-now is exposed at `/crawler/schedules/:targetId` and surfaced in the
  dashboard.

## Data growth

- Index hot filter columns on your domain entity as query patterns emerge.
- Consider partitioning/retention once volume is real.
- Object storage (MinIO/S3, already integrated via `S3StorageService`) is the place to
  offload images/snapshots/debug screenshots rather than the DB — debug mode already does
  this for its screenshots.

## Observability

- Per-job timing/stats (`CrawlJobEntity.stats`), a step-by-step debug trace with screenshots
  (see [crawler-lifecycle.md](./crawler-lifecycle.md#debug-mode)), and live resource gauges
  (above) all ship today.
- Future: surface queue depth and failure rate on the dashboard; alert on repeated
  target-level failures or accessibility changes.
