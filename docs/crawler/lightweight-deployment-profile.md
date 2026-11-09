# Lightweight crawler deployment profile

## Goal

Keep both crawler paths in the codebase while deploying only the lightweight path during the
current product stage:

- **HTTP/HTML crawling** remains the active path for agency extraction recipes.
- **Browser crawling with Camoufox** remains available as infrastructure for future sites,
  but its sidecar is not started in production today.

This reduces production resource usage without forcing a later redesign of the crawler
engine.

## What changed

- Production Compose does not start Camoufox, and the production environment example leaves
  `CAMOFOX_BASE_URL` empty. The devcontainer still provides Camoufox for development.
- The crawler dashboard retains **Websites** and **Recent runs**, and the later agency-first
  **Monitoring** tab/run detail and per-tour change timeline. Those report crawl outcomes
  and data quality, not host resources; current status is in [E1 state](../e1-state.md).
- The “System health” tab, browser-status indicator, resource gauges, browser login/profile
  actions, and browser scroll controls were removed from the product UI.
- The backend resource sampler, cAdvisor integration, crawler metrics endpoints, browser
  status endpoint, and per-job resource accounting were removed.

## What remains

- `BrowserGateway` and `CamofoxBrowserGateway`
- Browser tab, navigation, snapshot, screenshot, cookie, and session contracts
- Browser/session APIs and provider extension points
- Debug traces, including screenshots when a browser provider supplies them
- The devcontainer Camoufox service and its GeoIP-patched image

`CrawlRunHealthReport` also remains intentionally. It reports traversal completeness and
extracted-field quality and protects safe tour reconciliation. It is unrelated to the
removed “System health” dashboard feature.

The no-Instagram launch keeps this HTTP-only profile. Approved shared-pipeline correctness,
run-recovery and freshness hardening extend its existing evidence; they do not restore
Camoufox, cAdvisor or the removed resource sampler. Contracts and implementation status:
[E1 state](../e1-state.md) and the engine's Launch reliability contracts section.

## Re-enabling browser crawling

Run a Camoufox sidecar, set `CAMOFOX_BASE_URL` and `CAMOFOX_API_KEY`, and expose any required
browser-specific operator controls for the provider being enabled. The crawler engine and
gateway contracts do not need to be recreated.
