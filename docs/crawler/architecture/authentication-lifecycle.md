# Authentication Lifecycle

Some target sites require a logged-in session before crawling. Login is **OTP-based and
interactive**: a human starts it, the target sends a one-time code to a phone, and the human
enters that code through a client of the retained auth API. The current dashboard does not
expose this flow because its deployment does not run the browser sidecar. The platform
models authentication as a per-target state machine.

## State machine

```mermaid
stateDiagram-v2
    [*] --> LOGIN_REQUIRED
    LOGIN_REQUIRED --> OTP_PENDING : startLogin(phone)
    OTP_PENDING --> LOGGED_IN : submitOtp(code) [valid]
    OTP_PENDING --> ERROR : submitOtp [invalid] / error
    OTP_PENDING --> LOGIN_REQUIRED : logout
    LOGGED_IN --> LOGIN_REQUIRED : logout
    LOGGED_IN --> LOGIN_REQUIRED : session expired / checkSession fails
```

`CrawlerAuthStatus`: `LOGIN_REQUIRED · OTP_PENDING · LOGGED_IN · ERROR`

State lives on `CrawlSessionEntity` (one row per target): `authStatus`, `phone`,
`challengeRef` (correlates start→verify), `sessionData` (opaque provider payload — cookies,
tokens), `expiresAt`, `lastError`.

## HTTP contract (admin-guarded)

| Method & path | Body | Result (sanitized `AuthView`) |
|---|---|---|
| `GET  /crawler/targets/:id/auth` | — | current `{ authStatus, phone, expiresAt, lastError }` |
| `POST /crawler/targets/:id/auth/start` | `{ phone }` | `authStatus: OTP_PENDING` |
| `POST /crawler/targets/:id/auth/verify` | `{ otp }` | `authStatus: LOGGED_IN` (or `ERROR`) |
| `POST /crawler/targets/:id/auth/logout` | — | `authStatus: LOGIN_REQUIRED` |
| `POST /crawler/targets/:id/auth/reconcile` | — | re-validates live; flips to `LOGIN_REQUIRED` if invalid/expired |
| `POST /crawler/targets/:id/auth/reset` | — | hard-reset (see below); `authStatus: LOGIN_REQUIRED` |

> **Security:** the controller never returns `sessionData`. Only the sanitized `AuthView`
> (`toAuthView`) leaves the server.

## Session persistence & reset

Not every site needs the interactive OTP flow — some providers (e.g. one that just needs a
"warmed", un-blocked browser profile) can persist a session themselves via a port on
`CrawlContext`, without an operator ever seeing a login screen:

- **`ctx.saveSession(data, opts?)`** — wired to `CrawlSessionService.saveSession(targetId,
  data, opts)`. Call it from `provider.crawl()` after a successful warm-up/refresh to persist
  cookies/tokens as `sessionData`. Defaults `authStatus` to `LOGGED_IN` (pass `opts.status` to
  set `ERROR` etc., and `opts.expiresAt` for a TTL). This is how a provider stays DB-free
  while still keeping a durable session across runs.
- **`resetSession(targetId)`** (`CrawlSessionService`, exposed as `POST
  .../auth/reset`) — hard-resets a target: destroys the server-side Camoufox profile/cookies
  (`BrowserGateway.destroySession`) and clears the session row back to `LOGIN_REQUIRED`, even
  if there's no `sessionData` to speak of. Use it when a profile gets stuck
  blocked/CAPTCHA'd. Unlike `logout`, it always destroys the profile, so the next crawl
  starts completely clean. The API remains available for browser-enabled environments, but
  the current dashboard does not expose this action.

## Components

| Piece | Where | Role |
|---|---|---|
| `CrawlSessionService` | `sessions/crawl-session.service.ts` | Owns transitions; persists state; delegates the actual auth work |
| `CrawlerAuthProvider` | `providers/crawler-auth.interface.ts` | Site-specific auth strategy (implemented by your domain module) |

See [browser-gateway-camofox.md](../developer/browser-gateway-camofox.md) and
[authentication-providers.md](../developer/authentication-providers.md) for how to implement
a `CrawlerAuthProvider` against a real site.
