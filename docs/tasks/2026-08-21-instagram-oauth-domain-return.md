# Task — Return Instagram OAuth to the originating language domain

**Written:** 2026-08-21 · **Product backlog:** none
**Depends on:** `2026-08-21-localized-domain-routing.md` landed
**Source:** Founder-approved domain architecture from the 2026-08-21 Instagram integration discussion

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns whether it
is queued or in the backlog. A `ready`/`decision-complete` brief has no unresolved choice;
unresolved choices make it `blocked`.

## 0. Working set

**Read:** `apps/core-api/AGENTS.md`; `apps/pwa/AGENTS.md`; the Instagram OAuth, API bootstrap,
PWA connection UI, fetcher, environment, and deployment files named below;
`docs/engine/e2-engagement-agent.md` section 10; and
`docs/engine/instagram-integration.fa.md` sections 3 and 9. **Do not read:** unrelated
Instagram publishing/engagement workers, crawler implementation, other product domains, or
`docs/archive/`.

**Files and precedents.**

```text
apps/core-api/src/main.ts
  Nest bootstrap and current CORS configuration
apps/core-api/src/instagram/instagram.oauth.controller.ts
  authorize and fixed callback endpoints
apps/core-api/src/instagram/instagram.oauth.service.ts
  opaque state storage, code exchange, token persistence, and callback redirect
apps/core-api/src/instagram/dtos/
  request validation precedent for the Instagram module
apps/core-api/.env.example
  API, Meta callback, and public application URL contract
apps/pwa/src/app/[locale]/dashboard/agency/instagram/instagram.component.connection-card.tsx
  user-triggered Instagram connection flow
apps/pwa/src/app/[locale]/dashboard/agency/instagram/instagram.api.ts
  authorize request shape and shared fetcher usage
apps/pwa/src/libs/api/api.util.fetcher.ts
  bearer authentication, agency header, and absolute API base behavior
apps/pwa/constants.ts
  NEXT_PUBLIC_API_URL resolution
apps/pwa/.env.example
  public central API URL contract
docker-compose.yml
  API host routing and application environment wiring
```

**Task-specific invariants.**

- Meta receives one stable callback URL on the canonical English API hostname. Neither the
  initiating website host nor the browser locale changes `INSTAGRAM_REDIRECT_URI`.
- The opaque OAuth state remains single-use and server-side. It may carry a validated locale
  selector, but never a caller-supplied return URL.
- Instagram access tokens remain server-only and encrypted at rest through the existing
  account persistence path. No response, redirect, query string, log, or PWA state exposes a
  token.
- CORS limits which browser origins may read API responses; it does not replace bearer
  authentication, agency authorization, OAuth state validation, or webhook signatures.

## 1. Outcome

A user who starts Instagram connection from either the Persian or English website completes
Meta authentication through one canonical API callback and returns to the Instagram settings
page on the same language domain. Both website origins can call the central API through an
explicit CORS allowlist, while unapproved browser origins cannot read its responses.

## 2. Evidence and reason

Observed OAuth behavior: the authorize endpoint currently accepts no request body, cached
`OAuthState` contains only `agencyId` and `userId`, and the callback helper in
`instagram-oauth.service.ts` always redirects through one `APP_PUBLIC_URL`. The flow cannot
remember which language surface initiated authentication.

Observed API behavior: `apps/core-api/src/main.ts` calls `app.enableCors()` without an origin
allowlist. The shared PWA fetcher already supports an absolute `NEXT_PUBLIC_API_URL` and sends
bearer and agency headers, so a central API hostname requires an explicit preflight contract
rather than a new client transport.

Observed security boundary: `INSTAGRAM_REDIRECT_URI` is already used for both Meta's
authorize URL and the code exchange. Preserving that exact value is required for a stable
Meta callback and prevents the website hostname from becoming an OAuth redirect input.

## 3. Decided behavior

1. The API is served on a dedicated canonical hostname configured by `API_DOMAIN`; the PWA
   continues to address it through an absolute `NEXT_PUBLIC_API_URL`. Update the repository's
   API Traefik host rule and environment examples accordingly. Do not build callback URLs from
   `API_DOMAIN` in application code.
2. Keep `INSTAGRAM_REDIRECT_URI` as the one explicit, full callback URL, for example
   `https://api.example.com/api/v1/instagram/oauth/callback`. Use that identical configured
   string in both the Meta authorization request and the authorization-code exchange.
3. Replace the single OAuth return base with `PWA_PUBLIC_URL_FA` and
   `PWA_PUBLIC_URL_EN`. Each is an explicit trusted origin/base URL owned by the server. In
   domain mode they are the two prefix-free public website origins. Environment validation
   rejects missing, malformed, non-HTTP(S), credential-bearing, query-bearing, or
   fragment-bearing values.
4. The PWA authorize request sends exactly `returnLocale: 'fa' | 'en'`, sourced from the
   active next-intl locale. Add a validated request DTO; reject missing values, other locale
   strings, objects, and return URLs. Do not accept `origin`, `host`, `redirectTo`, or any
   arbitrary URL from the browser.
5. Add the validated locale to the existing server-side `OAuthState` alongside `agencyId`
   and `userId`. Preserve the current opaque random state value, TTL, one-time consumption,
   agency permission check, and cache behavior.
6. After a callback with valid state, map `returnLocale` to the corresponding server-owned
   PWA base and redirect to the existing Instagram settings result path. Preserve the current
   success and error result values. A Meta denial with valid state returns to the initiating
   locale as well.
7. If state is missing, invalid, expired, or already consumed, redirect to the English PWA
   base with the existing `invalid_state` result. This is the only fallback because an
   untrusted or absent state cannot select a destination.
8. Configure Nest CORS with the exact origins derived from `PWA_PUBLIC_URL_FA` and
   `PWA_PUBLIC_URL_EN`. Keep credentialed CORS disabled because browser authentication uses
   bearer headers rather than cross-origin cookies. Allow the methods used by the API and
   preflight, and at least `Authorization`, `Content-Type`, and `X-Agency-Id`. Do not reflect
   arbitrary origins and do not use wildcard origins.
9. Requests without an `Origin` header remain accepted so Meta webhooks, server-to-server
   callers, health checks, and workers continue to reach their existing guards and signature
   checks. A disallowed browser origin receives no permissive CORS response headers; endpoint
   authorization behavior itself is unchanged.
10. Existing connected Instagram accounts and encrypted tokens require no migration. This
    task changes only new authorize attempts, callback destination selection, browser origin
    policy, and deployment configuration.

## 4. Scope

**In:**

- The Instagram authorize request DTO, PWA request payload, server-side OAuth state, and safe
  locale-to-return-base mapping.
- Fixed-callback behavior and callback result redirects for success, Meta denial, exchange
  failure, and invalid state.
- Strict Nest CORS configuration for the two approved PWA origins and continued no-origin
  access for non-browser integrations.
- Central API host routing plus API/PWA environment examples and Compose wiring required for
  the three-host topology.
- Focused API and PWA tests for request validation, state handling, redirect selection,
  callback consistency, and CORS headers.

**Out:**

| Deferred | Why it stays out |
|---|---|
| PWA locale-domain routing | Must land through the prerequisite brief before this one is claimed. |
| Live DNS, TLS, and reverse-proxy rollout | These require deployment access and remain founder-owned operations. |
| Meta developer-dashboard callback edits, business verification, or App Review | These are external operational steps, not repository changes. |
| Shared login or SSO between website domains | The approved change covers Instagram OAuth return routing, not site authentication federation. |
| Instagram token refresh, deauthorization, or deletion workflows | Existing lifecycle scope is unchanged. |
| Asset/CDN hostname changes | They are unrelated to API and OAuth origins. |
| Returning to an arbitrary pre-OAuth page | The destination remains the existing Instagram settings result path to avoid open redirects. |

## 5. Decisions and blockers

- **Blocker:** `2026-08-21-localized-domain-routing.md` must land first so the two trusted
  public PWA destinations and their prefix-free path contract exist. The behavior above is
  otherwise decision-complete; move this queue row to `ready` after that brief lands.

## 6. Verification bar

- `pnpm --filter core-api lint` and `pnpm --filter pwa lint` pass, and their auto-fix diffs
  contain no unrelated changes.
- `pnpm --filter core-api build` passes because API bootstrap and deployment/runtime
  configuration change.
- An authenticated authorize request with `returnLocale: 'fa'` stores only the validated
  locale in opaque state and produces a Meta URL whose `redirect_uri` exactly equals
  `INSTAGRAM_REDIRECT_URI`; the English case produces the same callback URI.
- The authorize endpoint rejects a missing locale, unsupported locale, full URL, and extra
  redirect-style fields without contacting Meta or storing OAuth state.
- Valid Persian and English callback states redirect to the corresponding trusted PWA base
  and existing Instagram result path for success, Meta denial, and exchange failure. Query
  parameters contain the result only and never a Meta access token.
- Missing, expired, consumed, and fabricated state values redirect only to the English PWA
  base with `result=invalid_state`; no callback input can select another host.
- Preflight from each configured PWA origin returns that exact allowed origin and permits
  `Authorization`, `Content-Type`, and `X-Agency-Id`. Preflight from an unknown origin returns
  no permissive `Access-Control-Allow-Origin` value.
- A representative no-origin health or server request and a signed webhook request still
  reach their existing handlers; an invalid webhook signature remains rejected.
- Existing agency authorization is still enforced on the authorize endpoint, and inspection
  of API responses, redirects, browser storage, and captured logs finds no Instagram access
  token.
- No verification step performs a real Meta authorization, token exchange, publish action,
  webhook subscription change, or outbound engagement action; use mocks/fixtures for Meta
  traffic.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | `docs/engine/e2-engagement-agent.md` section 10 for the three-host environment and OAuth runtime contract; `docs/engine/instagram-integration.fa.md` sections 3 and 9 for locale-bound return routing, fixed callback ownership, token boundary, and CORS. |
| Milestone status, blocker, or next step | `docs/e2-state.md` only if the implementation changes an existing gate, blocker, or next step. |
| Product scope, priority, or gate | None. |
