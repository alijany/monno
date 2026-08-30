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
- The crawler dashboard now contains only **Websites** and **Recent runs**.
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

## Re-enabling browser crawling

Run a Camoufox sidecar, set `CAMOFOX_BASE_URL` and `CAMOFOX_API_KEY`, and expose any required
browser-specific operator controls for the provider being enabled. The crawler engine and
gateway contracts do not need to be recreated.
