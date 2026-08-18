# Architecture Overview

The crawling platform is a single backend module plus a dashboard domain:

- **`apps/core-api/src/crawler/`** — a **generic, domain-agnostic crawling engine**: targets,
  auth sessions, the Bull job queue + worker, scheduling, the browser gateway, and the
  provider/sink registries. It knows nothing about any specific site or domain entity.
- **`apps/pwa/src/app/[locale]/dashboard/crawler/`** — the dashboard.

A **domain module** (not included — see
[adding-a-website-integration.md](../developer/adding-a-website-integration.md)) uses the
engine: it owns a domain entity/store, implements a `CrawlResultSink`, implements one or more
`CrawlerProvider`s for the sites it crawls, and registers them with the engine at startup.

The engine depends only on shared infra (MikroORM base classes, Bull/Redis, the auth guards,
S3/RustFS for debug screenshots) and exposes everything over HTTP.

## High-level diagram

```mermaid
flowchart TB
    subgraph PWA["apps/pwa"]
        UI1["/dashboard/crawler\ntargets · browser status · OTP login · run job (+debug toggle)"]
    end

    subgraph ENGINE["core-api/src/crawler (generic engine)"]
        CTR["Controllers\ntargets · sessions(OTP) · jobs · schedules"]
        SVC["Services\nCrawlTargetService · CrawlSessionService · CrawlJobService"]
        QUEUE[("Bull queue\n(Redis)")]
        PROC["CrawlJobProcessor\n(+ CrawlDebugRecorder)"]
        PREG["CrawlerProviderRegistry"]
        SREG["CrawlResultSinkRegistry"]
        GREG["CrawlGateRegistry"]
        GW["CamofoxBrowserGateway"]
        S3[("Object storage\n(debug screenshots)")]
    end

    subgraph DOMAIN["your domain module (not included)"]
        PROV["YourCrawlerProvider"]
        SINK["YourResultSink"]
        GATE["YourCrawlGate (optional)"]
        DB[(Postgres)]
    end

    CAM["Camoufox sidecar"]

    PWA -->|"HTTP (admin-guarded REST)"| CTR
    CTR --> SVC
    SVC -->|enqueue| QUEUE --> PROC
    PROC -->|"resolve(siteKey)"| PREG --> PROV
    PROC -->|"resolve(siteKey)"| SREG --> SINK
    SVC -->|"blockReason(target)"| GREG --> GATE
    PROV -->|BrowserGateway| GW -->|HTTP| CAM
    PROC -->|"crawl() → RawCrawlItem[]"| SINK
    SINK --> DB
    PROC -->|"debug-mode screenshots"| S3
    PROV -. registers with .-> PREG
    SINK -. registers with .-> SREG
    GATE -. registers with .-> GREG
```

The engine resolves a **provider** and a **sink** by the target's `siteKey`, runs
`provider.crawl()` to get domain-agnostic `RawCrawlItem`s, and hands them to the sink. When a
job runs with `debug: true`, the processor also wraps the run with a `CrawlDebugRecorder` that
providers can call into via `ctx.recordStep()` — see [crawler-lifecycle.md](./crawler-lifecycle.md#debug-mode).

## Module map

### Engine — `core-api/src/crawler/`

| Area | Path | Responsibility |
|---|---|---|
| Constants/enums | `crawler.constants.ts` | Generic status enums, queue name, `BROWSER_GATEWAY` token |
| Targets | `targets/` | Registered sites: entity, CRUD, status, browser-health endpoint |
| Sessions | `sessions/` | Interactive OTP state machine, session storage |
| Jobs | `jobs/` | Job entity, Bull producer (`CrawlJobService`) + worker (`CrawlJobProcessor`), debug recorder |
| Scheduling | `scheduling/` | `CrawlScheduleEntity` + service (cron via `SchedulerRegistry`) + admin API |
| Providers | `providers/` | `CrawlerProvider`/`CrawlerAuthProvider` interfaces + registry (no concrete impls) |
| Sink | `sink/` | `CrawlResultSink` interface + registry (the domain seam) |
| Gate | `gate/` | `CrawlGate` interface + registry — the domain's answer to "may this target be read right now?" |
| Browser | `browser/` | `BrowserGateway` interface + `CamofoxBrowserGateway` HTTP client |
| Metrics | `metrics/` | `ResourceMetricsService` (capacity model) + `CadvisorClient` + `GET /crawler/metrics` |

### Domain module (you write this)

A domain module (e.g. `products/`) owns:

| Area | Responsibility |
|---|---|
| Entity/API | Your persisted record + search API |
| Sink | `CrawlResultSink` impl: interpret `RawCrawlItem.data` and upsert |
| Providers | `CrawlerProvider` (+ `CrawlerAuthProvider` if the site needs login) per site |
| Gate | Optional `CrawlGate` impl: refuse runs the domain's own records forbid |
| Wiring | A `*.registration.ts` (`OnModuleInit`) that registers providers/sink/gate with the engine's registries; optionally a `*.bootstrap.service.ts` to seed default targets |

See [adding-a-website-integration.md](../developer/adding-a-website-integration.md) for the
full checklist.

## Key abstractions (the extension points)

1. **`CrawlerProvider`** (`crawler/providers/crawler-provider.interface.ts`)
   A site-specific crawler. Receives a `CrawlContext`, returns `RawCrawlItem[]` (a stable
   `externalId` + an opaque `data` bag). Knows nothing about NestJS, HTTP or the DB.

2. **`CrawlerAuthProvider`** (`crawler/providers/crawler-auth.interface.ts`)
   A site-specific auth strategy driving `startLogin → submitOtp → checkSession/logout`.

3. **`CrawlResultSink`** (`crawler/sink/crawl-sink.interface.ts`)
   The domain seam. Consumes a provider's `RawCrawlItem[]` and persists them into a domain
   store. A domain module registers one sink for all of its site keys.

4. **`CrawlGate`** (`crawler/gate/crawl-gate.interface.ts`)
   The other domain seam: whether a target may be read *at all* right now. The engine knows
   a target; only the domain knows whether the business behind it still consents, still
   exists and is still allowed to be read. Asked at both doors a run enters — when a job is
   enqueued, and again by the worker before it opens a browser, so a stop recorded while a
   job sat in the queue cancels that job. A gate answers with a *reason* rather than a
   boolean, which is why a site with no registered gate is simply not blocked. Registered
   per `siteKey`, like a sink; see `e4-agency-shell.md` §2.10 for the shipped implementation
   (an agency's suspension or a rejected website stopping its crawl).

5. **`BrowserGateway`** (`crawler/browser/browser-gateway.interface.ts`)
   A transport-agnostic browser. The shipped impl talks to the Camoufox stealth-browser
   sidecar over HTTP; swap the `BROWSER_GATEWAY` provider to change backends. Also exposes
   `screenshot()`, used by debug mode.

6. **`CrawlDebugRecorder`** (`crawler/jobs/crawl-debug.recorder.ts`)
   Created by the processor when a job runs with `debug: true`. Providers call
   `ctx.recordStep({ name, info, url, screenshot })` to leave a breadcrumb; screenshots are
   uploaded to object storage and the trace is persisted onto the job for the dashboard.

7. **`saveSession` / `resetSession`** (`CrawlContext.saveSession`, `CrawlSessionService`)
   Lets a provider persist or hard-reset session material without an interactive OTP flow or
   any DB access of its own — see
   [authentication-lifecycle.md](./authentication-lifecycle.md#session-persistence--reset).

8. **`ResourceMetricsService`** (`crawler/metrics/resource-metrics.service.ts`)
   Samples CPU/RAM continuously and accounts per-job cost (`beginJob`/`endJob`), powering
   `GET /crawler/metrics` and the dashboard's live gauges — see
   [scaling-strategy.md](./scaling-strategy.md#resource-metrics--capacity-model).

9. **`CheerioCrawlerProvider`** (`crawler/providers/cheerio/cheerio-crawler.provider.ts`)
   An optional abstract base for public, SSR-rendered sites — a lightweight alternative to a
   `BrowserGateway`-driven provider. Handles HTTP fetch (with retry/backoff), pagination, and
   debug-step recording generically; a subclass only implements selector-based parsing. See
   [cheerio-crawler-provider.md](../developer/cheerio-crawler-provider.md).

## Why this shape

- **Engine vs domain.** The engine never imports domain code; domain modules register
  providers, sinks and gates against the engine's registries (`*.registration.ts`). Onboarding a new
  vertical is a new module + entity + sink — no engine changes.
- **Two provider styles, one engine.** A provider can drive a real browser
  (`BrowserGateway`/Camoufox) or fetch plain HTML (`CheerioCrawlerProvider`) — the engine
  doesn't care which; both return the same `RawCrawlItem[]` shape.
- **Decoupling.** Providers/sinks are plain classes behind interfaces; the registries are the
  only place that knows concrete types.
- **Debuggable by construction.** Any provider gets step-by-step screenshot tracing for free
  by calling the optional `ctx.recordStep()` port — no per-provider storage/DB code needed.
