# Crawler Lifecycle

The journey of a crawl from "press run" to persisted records in the dashboard.

## 1. Target registration

A **target** is a registered website (`CrawlTargetEntity`). Targets are seeded on startup by
a domain module's `*.bootstrap.service.ts` and can also be created via `POST /crawler/targets`.
Each target carries a `siteKey` that links it to a `CrawlerProvider` in the registry.

Target status (`CrawlTargetStatus`): `READY · RUNNING · ERROR · NOT_CONFIGURED`
Reachability (`TargetAccessibility`): `ONLINE · OFFLINE · UNKNOWN`

## 2. (Optional) authentication

If `target.requiresAuth` is true, its provider can use the retained session/auth APIs. The
current dashboard does not expose browser login controls because the deployed service does
not run Camoufox — see [authentication-lifecycle.md](./authentication-lifecycle.md).

## 3. Job creation & enqueue

`POST /crawler/targets/:id/jobs` → `CrawlJobService.enqueue`:

1. Asks the target's `CrawlGate`, if its domain registered one, whether the target may be
   read right now; a reason means `409` and no job row — every run enters here, so the
   domain's stop is enforced once rather than at each caller.
2. Claims the target: inserts a `CrawlJobEntity` in `PENDING` with the request's
   free-form `params` (queries, filters, pagination, `debug`, ... — whatever the provider
   expects). A partial unique index admits one live (`PENDING`/`QUEUED`/`RUNNING`) run per
   target, so when one exists — a second click, another process's cron tick — that run is
   returned instead and nothing new is queued.
3. Adds `{ jobId }` to the Bull `crawl-jobs` queue under the stable id `crawl-job-<id>`,
   counting the attempt first (at most three per run).
4. Moves the job to `QUEUED` only if it is still `PENDING`: a late acknowledgement never
   downgrades a run a worker already started.

Job status (`CrawlJobStatus`): `PENDING → QUEUED → RUNNING → COMPLETED | FAILED | CANCELED`.
A `FAILED` run the engine finalized itself carries `failureReason`: `interrupted`,
`timed_out`, `dispatch_failed` or `legacy_unknown`.

## 4. Processing (the worker)

`CrawlJobProcessor` (a Bull `@Processor`) picks up the job. It runs inside a MikroORM
`@CreateRequestContext()` because Bull executes outside the HTTP request lifecycle.

```mermaid
flowchart TD
    A0([QUEUED]) --> A1{CrawlGate\nblockReason?}
    A1 -->|reason| A2([CANCELED\nreason persisted as error])
    A1 -->|null| S{start: PENDING/QUEUED → RUNNING\nwith lease + 2h deadline}
    S -->|not unstarted| X([this delivery does nothing])
    S -->|started| B[Resolve provider + sink\nload stored session]
    B --> D[provider.crawl\(ctx with abort signal\)\nlease renewed every 30s]
    D --> L{lock run row\nlease still ours?}
    L -->|no| N([nothing written])
    L -->|yes| E[sink.consume + COMPLETED\none transaction]
    E --> P[post-commit work\nimage deletes, notifications]
    D -->|error| H([FAILED error\nonly while still the owner])
    D -->|deadline| T([FAILED timed_out])
```

The gate is asked again here, not only at enqueue: a job can sit in the queue while its
domain stops the target under it. That outcome is `CANCELED` rather than `FAILED` — nothing
was attempted, and a stop is not an error to chase.

**Ownership.** A delivery only runs a crawl it could move from unstarted to `RUNNING`; a
second delivery of the same job (Bull stalled-job redelivery, a duplicate add) finds it
running or finished and returns. The worker renews a two-minute lease every 30 seconds and
aborts the provider's `ctx.signal` when renewal is refused (canceled or reaped) or the
two-hour deadline arrives. The sink commits inside the same transaction as the run's
`COMPLETED` row, behind a row lock that re-checks the lease, so a worker that lost the run
writes nothing, and a crash after that commit leaves a completed run rather than a second
absence observation to make. Sinks defer effects outside the database through
`ctx.afterCommit`.

**Recovery.** `CrawlJobReconciler` runs at bootstrap and every minute. Running rows whose
lease lapsed are `interrupted`, past the deadline `timed_out`, and leaseless rows from
before ownership existed `legacy_unknown`; rows a committing worker holds are skipped. This
is decided from the database alone, so an unreachable Redis never makes a live worker look
dead. Unstarted rows the queue no longer holds are re-added under the same id, at least 60
seconds apart; after three attempts they fail as `dispatch_failed`, releasing the target.
Nothing re-runs a crawl that started: an operator starts a new run.

On success the target is set back to `READY` and `lastCrawledAt` is stamped. On failure the
target goes to `ERROR` with `lastError`; a cancel of a running job sets it back to `READY`.

The processor hands the provider a `saveSession` port on `CrawlContext` so a provider can persist
refreshed session material (cookies, warm-up tokens) without touching the DB directly — see
[authentication-lifecycle.md](./authentication-lifecycle.md#session-persistence--reset).

## 5. Storage & display

The resolved `CrawlResultSink` interprets each `RawCrawlItem.data` and persists it into
whatever entity the domain module owns, keyed by `(target, externalId)` so re-crawls update
rather than duplicate. See [data-flow.md](./data-flow.md) for the raw → persisted seam.

## Debug mode

Any job can be run with a step-by-step trace instead of (or alongside) its normal output —
useful for seeing exactly where a crawl got blocked, captcha'd, or stuck.

1. **Enable it** by passing `debug: true` inside the job's `params` when enqueuing
   (`POST /crawler/targets/:id/jobs`, or the "حالت اشکال‌زدایی" toggle in the dashboard's run
   modal).
2. The processor checks `crawlJob.params?.debug` and, if set, constructs a
   `CrawlDebugRecorder` (`crawler/jobs/crawl-debug.recorder.ts`) and passes `debug: true` +
   `recordStep` on the `CrawlContext` handed to `provider.crawl()`.
3. Inside `crawl()`, a provider calls `ctx.recordStep?.({ name, info?, url?, screenshot? })`
   at any point worth capturing. `screenshot` comes from `BrowserGateway.screenshot(tabId)`
   (base64 PNG) when the provider drives a real browser.
4. The recorder uploads each screenshot to object storage
   (`crawler-debug/job-<id>/<n>-<ts>.png`) and buffers `{ name, at, info, url, level,
   screenshotUrl }` steps. It **never throws** — a broken upload can't fail the crawl it's
   observing.
5. On both the success and failure path, the processor sets `crawlJob.debug = recorder.getSteps()`
   before persisting the job.
6. The dashboard's job list flags jobs that have a debug trace (bug icon); clicking one opens
   `JobDebugModal`, which fetches `GET /crawler/jobs/:id` and renders each step with its
   screenshot.

Debug mode is entirely additive: a provider that never calls `recordStep` behaves exactly as
before, and `debug`/`recordStep` are optional on `CrawlContext`.

## Sequence (happy path, debug mode on)

```mermaid
sequenceDiagram
    participant D as Dashboard
    participant A as API/Service
    participant B as Bull
    participant P as Processor
    participant Pr as Provider
    participant S3 as Object storage
    participant DB as DB

    D->>A: POST /targets/:id/jobs { params: { debug: true } }
    A->>B: create + enqueue
    A-->>D: QUEUED
    B->>P: job
    P->>Pr: crawl(ctx) with recordStep
    Pr->>P: recordStep({ name, screenshot })
    P->>S3: upload screenshot
    Pr-->>P: raw[]
    P->>DB: sink.consume + persist debug trace
    P->>DB: COMPLETED
    D->>A: GET /crawler/jobs/:id
    A->>DB: query
    DB-->>A: job + debug steps
    A-->>D: steps + screenshot URLs
```
