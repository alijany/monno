# Crawler Platform Documentation

This directory documents the **AI-friendly crawling infrastructure** included in this
boilerplate: a domain-agnostic engine for running scheduled or one-off crawl jobs against any
number of target websites, with an admin dashboard, browser-session infrastructure, and a
step-by-step debug mode.

> **Status.** The generic engine (`apps/core-api/src/crawler/`) and its targets, sessions,
> jobs, schedules and debug traces are built. This repository also has a concrete agency
> integration: `extraction/` supplies the HTTP recipe provider and `tour/` supplies its
> sink, with three checked-in pilot recipes. Agency monitoring and per-tour change history
> are built; generic Iranian/foreign HTTP pipeline correctness, run recovery and freshness need the approved
> launch work in [E1 state](../e1-state.md). These are not claims of production readiness.
> The current deployment does not run the Camoufox sidecar or expose its controls in the
> dashboard. For another domain/provider use
> [adding-a-website-integration.md](./developer/adding-a-website-integration.md); future
> expansion is in [roadmap.md](./roadmap.md).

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
- Agency extraction is already wired through `RecipeCrawlerProvider` and `TourSink`;
  [E1 state](../e1-state.md) owns actual coverage and launch gaps. See
  [adding-a-website-integration.md](./developer/adding-a-website-integration.md) for another domain.
- Run any job with `debug: true` in its params to get a step-by-step trace (and screenshots
  when a browser-backed provider supplies them), inspectable from the dashboard's job list — see
  [crawler-lifecycle.md](./architecture/crawler-lifecycle.md#debug-mode).
