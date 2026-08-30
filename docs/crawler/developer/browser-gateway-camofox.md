# Browser Gateway (Camoufox)

Providers that need a real browser depend on the `BrowserGateway` interface
(`browser/browser-gateway.interface.ts`), **not** on any concrete browser. The shipped
implementation, `CamofoxBrowserGateway`, is an HTTP client for the Camoufox stealth-browser
sidecar.

> **Status:** validated (Phase 2). `CamofoxBrowserGateway` has been exercised against a live
> camofox-browser **v1.11.x** sidecar — the request/response mapping, bearer auth, health
> wiring, and retry/timeout handling below reflect the real API. Providers that don't need a
> browser (e.g. one that hits a JSON API directly) never touch this gateway, so the platform
> still runs without Camoufox configured.

## What is Camoufox?

[`@askjo/camofox-browser`](https://github.com/jo-inc/camofox-browser) is a stealth headless
browser (Firefox with C++-level fingerprint spoofing) exposed as a **REST server** (default
port `9377`). It's designed to bypass bot detection and is a drop-in alternative to
Playwright/Puppeteer for AI agents. Key traits:

- **Accessibility snapshots** with stable element refs (`e1`, `e2`, …) — far smaller than
  raw HTML and ideal for LLM-driven extraction.
- **Proxy support** (residential / back-connect) via env.
- **Persistent profiles / cookies** for durable sessions.

## Running the sidecar

```bash
npx @askjo/camofox-browser            # serves http://localhost:9377
# or Docker (see the upstream repo)
```

Then configure the API:

```
CAMOFOX_BASE_URL=http://localhost:9377   # http://camofox:9377 in docker-compose
CAMOFOX_API_KEY=...                      # required by some endpoints (cookies/sessions)
# optional proxying, read by the sidecar itself:
PROXY_HOST= PROXY_PORT= PROXY_USERNAME= PROXY_PASSWORD= PROXY_STRATEGY=backconnect
```

The devcontainer runs the `camofox` service alongside the stack. Production Compose keeps
the service disabled and the production environment leaves `CAMOFOX_BASE_URL` empty. Its REST API is
available to the application container at `http://camofox:9377`. From a browser
tab running inside Camofox, use `http://db/` to reach nginx/frontend because the
`app` container shares the `db` service's network namespace; `localhost` inside
that browser refers to the Camofox container itself.

### Custom image: GeoIP forced on

The retained Compose definitions build the `camofox` service from **`./comuafox`** rather than pulling the
stock image. The stock `@askjo/camofox-browser` image only enables Camoufox's GeoIP alignment
when a proxy is configured; with no proxy it hard-codes a US locale/timezone/geolocation on
every context, which is a glaring mismatch on a non-US IP and gets flagged by bot detection on
sight. `comuafox/Dockerfile` patches the stock image so GeoIP is always on, deriving the
fingerprint from the real exit IP instead. See `comuafox/README.md` for details and how to
rebuild it. The patch also excludes camoufox-js's optional default uBlock addon because a
failed runtime download leaves an empty directory that prevents later browser launches.

## The interface

```ts
interface BrowserGateway {
  isAvailable(): Promise<boolean>;
  health(): Promise<BrowserHealth>;            // internal availability check
  createTab(opts: { sessionId; url? }): Promise<BrowserTab>;
  navigate(tabId, url): Promise<void>;
  snapshot(tabId): Promise<PageSnapshot>;      // accessibility text + refs
  screenshot(tabId): Promise<BrowserScreenshot>; // base64 PNG, used by debug mode
  click(tabId, ref): Promise<void>;
  type(tabId, ref, text): Promise<void>;
  importCookies(sessionId, cookies): Promise<void>;
  exportCookies(sessionId): Promise<BrowserCookie[]>;  // see "Cookies" below
  closeTab(tabId): Promise<void>;
}
```

`sessionId` maps to Camoufox's `userId`/profile, so cookies and tabs are scoped per target
(`target-<id>`).

## REST mapping (CamofoxBrowserGateway)

Camoufox scopes **every tab operation** to the owning `userId`. The interface only passes a
`tabId`, so the gateway keeps an internal `tabId → sessionId` map (populated in `createTab`,
cleared in `closeTab`) and injects `userId` on each call.

| Gateway method | Camoufox endpoint | Notes |
|---|---|---|
| `health` / `isAvailable` | `GET /health` | `{ ok, engine, browserConnected, activeTabs, activeSessions }` |
| `createTab` | `POST /tabs` `{ userId, sessionKey, url }` | returns `{ tabId, url }` (mapped to `BrowserTab.id`) |
| `navigate` | `POST /tabs/:id/navigate` `{ userId, url }` | |
| `snapshot` | `GET /tabs/:id/snapshot?userId=` | returns `{ url, snapshot, refsCount }`; `snapshot` is **text** |
| `screenshot` | `GET /tabs/:id/screenshot?userId=` | returns raw PNG bytes (not JSON); gateway reads them as `arraybuffer` and base64-encodes for [debug mode](../architecture/crawler-lifecycle.md#debug-mode) |
| `click` | `POST /tabs/:id/click` `{ userId, ref }` | |
| `type` | `POST /tabs/:id/type` `{ userId, ref, text }` | |
| `importCookies` | `POST /sessions/:userId/cookies` | **bearer** auth (`Authorization: Bearer $CAMOFOX_API_KEY`) |
| `closeTab` | `DELETE /tabs/:id?userId=` | |

### Snapshots are text

`PageSnapshot.text` carries Camoufox's compact accessibility tree (indented, with inline refs
like `- link "Learn more" [e1]`), not a JSON node tree — it's the natural input for LLM-driven
extraction (Phase 6). `PageSnapshot.tree` is reserved for a future parser and is not populated.

### Cookies / sessions

Cookie **import** is bearer-gated. There is **no cookie-export endpoint** — Camoufox persists
profiles/cookies server-side per `userId` (the persistence plugin, backed by the `browser-data`
volume). `exportCookies()` therefore throws a `BrowserGatewayError`; durable session state
lives on `CrawlSessionEntity` instead, via the `saveSession` port and `resetSession` — see
[authentication-lifecycle.md](../architecture/authentication-lifecycle.md#session-persistence--reset).

### Reliability

All sidecar calls go through one helper that applies a timeout, bearer auth, and
**transient-failure retries** with exponential backoff (network errors, 5xx, 429, timeouts).
Failures are mapped to a typed `BrowserGatewayError` (`operation`, `status`, `transient`).
Tunables: `CAMOFOX_TIMEOUT_MS`, `CAMOFOX_MAX_RETRIES`, `CAMOFOX_RETRY_DELAY_MS`,
`CAMOFOX_HEALTH_TIMEOUT_MS`.

Browser availability is checked internally through `gateway.health()`/`isAvailable()`; it
is not exposed as a product health endpoint or dashboard status.

## Swapping the backend

To use a different browser (e.g. in-process Playwright) implement `BrowserGateway` and
change one line in `crawler.module.ts`:

```ts
{ provide: BROWSER_GATEWAY, useClass: MyOtherBrowserGateway }
```

No provider code changes.
