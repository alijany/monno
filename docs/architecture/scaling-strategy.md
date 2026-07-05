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
- **Sessions.** Camoufox can persist profiles/cookies; pair that with `CrawlSessionEntity`
  for durable logins.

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

## Observability (future)

- Persist per-job timing/stats (already on `CrawlJobEntity`; debug mode adds a step-by-step
  trace on top for ad-hoc diagnosis).
- Add structured logs/metrics around the processor and gateway; surface queue depth and
  failure rate on the dashboard.
