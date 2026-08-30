# Crawler Platform Documentation

This directory documents the **AI-friendly crawling infrastructure** included in this
boilerplate: a domain-agnostic engine for running scheduled or one-off crawl jobs against any
number of target websites, with an admin dashboard, browser-session infrastructure, and a
step-by-step debug mode.

> **Status.** The engine (`core-api/src/crawler/`) is complete and ships with **no concrete
> site provider** — it's a foundation, not a worked example. Plug in your own domain module
> (entity + `CrawlResultSink` + one or more `CrawlerProvider`s) to onboard a real site; see
> [adding-a-website-integration.md](./developer/adding-a-website-integration.md). Everything
> else — targets, sessions (+ persistence/reset), the job queue/worker, scheduling,
> **debug traces**, and a GeoIP-patched Camoufox image (`comuafox/`) — remains available to
> providers. The current deployment does not run the Camoufox sidecar or expose its controls
> in the dashboard. See
> [roadmap.md](./roadmap.md).

## How the docs are organized

### Architecture
- [overview.md](./architecture/overview.md) — components, module map, key abstractions
- [lightweight-deployment-profile.md](./lightweight-deployment-profile.md) — why production currently runs without Camoufox
- [crawler-lifecycle.md](./architecture/crawler-lifecycle.md) — target → job → provider → sink, plus debug mode
- [authentication-lifecycle.md](./architecture/authentication-lifecycle.md) — interactive OTP state machine
- [data-flow.md](./architecture/data-flow.md) — the raw → persisted seam a domain module implements
- [scaling-strategy.md](./architecture/scaling-strategy.md) — queues, proxies, multi-site, multi-worker

### Developer guides
- [adding-a-crawler.md](./developer/adding-a-crawler.md)
- [adding-a-website-integration.md](./developer/adding-a-website-integration.md)
- [authentication-providers.md](./developer/authentication-providers.md)
- [extraction-pipelines.md](./developer/extraction-pipelines.md)
- [browser-gateway-camofox.md](./developer/browser-gateway-camofox.md)
- [cheerio-crawler-provider.md](./developer/cheerio-crawler-provider.md) — lightweight, no-browser provider for public SSR sites

### Roadmap
- [roadmap.md](./roadmap.md) — recommended implementation path for future phases

## TL;DR for the impatient

- Engine: [`apps/core-api/src/crawler/`](../../apps/core-api/src/crawler) — targets, auth
  sessions, jobs/queue, scheduling, provider + sink registries, browser gateway.
- Frontend dashboard: `apps/pwa/src/app/[locale]/dashboard/crawler/`
- No domain module ships by default — see
  [adding-a-website-integration.md](./developer/adding-a-website-integration.md) to add one.
- Run any job with `debug: true` in its params to get a step-by-step trace (and screenshots
  when a browser-backed provider supplies them), inspectable from the dashboard's job list — see
  [crawler-lifecycle.md](./architecture/crawler-lifecycle.md#debug-mode).
