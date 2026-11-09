# Scaling Strategy

How the foundation is meant to grow from zero providers to a multi-site platform. Most of
this is **future** work; this document records the intended direction so later phases don't
re-derive it.

## Concurrency & throughput

- **Queue-based already.** Jobs run on a Bull (`crawl-jobs`) queue backed by Redis, so work
  is decoupled from the request and survives restarts. Scaling out is "run more workers".
- **Per-target serialization.** PostgreSQL admits one live run per target (a partial
  unique index), and each run is queued under a stable Bull id and owned through a
  renewed lease, so more workers never put two runs on one site at once
  ([crawler-lifecycle.md](./crawler-lifecycle.md#4-processing-the-worker)). The queue
  `limiter` still bounds total throughput.
- **Rate limiting / politeness.** Add per-target crawl-delay + concurrency to
  `target.config` and honor it in providers (and/or queue `limiter`). Respect robots and
  site ToS.

## Browser fleet (Camoufox)

- The `BrowserGateway` is an HTTP client, so browser capacity scales independently of the
  API. The current production Compose does not run a sidecar; when browser crawling is
  enabled again, run N Camoufox sidecars behind a load balancer, or one per worker.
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
- Every process registers every cron. An occurrence (its intended UTC due instant) is
  claimed by moving the schedule's `lastOccurrenceAt` forward with a compare-and-set
  conditioned on the schedule `revision`, so one process runs it; a restart claims at most
  the newest missed occurrence. Editing, pausing or resuming bumps the revision and cancels
  that schedule's unstarted runs.

## Data growth

- Index hot filter columns on your domain entity as query patterns emerge.
- Consider partitioning/retention once volume is real.
- Object storage (MinIO/S3, already integrated via `S3StorageService`) is the place to
  offload images/snapshots/debug screenshots rather than the DB — debug mode already does
  this for its screenshots.

## Observability

- Per-job result stats (`CrawlJobEntity.stats`) and a step-by-step debug trace (with
  screenshots when supplied by a browser provider) ship today — see
  [crawler-lifecycle.md](./crawler-lifecycle.md#debug-mode).
- Future: surface queue depth and failure rate on the dashboard; alert on repeated
  target-level failures or accessibility changes.
