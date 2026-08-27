# Task — Let a person sign in with their Google account

**Written:** 2026-08-27 · **Product backlog:** none
**Depends on:** email OTP sign-in (backend transport and endpoints) and the login panel's
channel control — both landed 2026-08-27; their briefs are closed and deleted
**Source:** Founder decision, 2026-08-27 email/Google authentication study

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns whether it
is queued or in the backlog. A `ready`/`decision-complete` brief has no unresolved choice;
unresolved choices make it `blocked`.

## 0. Working set

**Read:** `apps/core-api/AGENTS.md`; `apps/pwa/AGENTS.md`; the Instagram OAuth pair below as
the precedent for the whole flow; and the auth files this brief extends. **Do not read:**
Instagram publishing, messaging or account services; the notification module; crawler code;
or `docs/archive/`.

**Files and precedents.**

```text
apps/core-api/src/instagram/instagram.oauth.service.ts
  the precedent for every structural decision here: single-use unguessable state in the
  cache carrying what the callback cannot be trusted for, server-side code exchange, and
  identity read from a profile endpoint rather than from the token response
apps/core-api/src/instagram/instagram.oauth.controller.ts
  authorize endpoint returning a URL, fixed callback endpoint, and the redirect back out
  through APP_PUBLIC_URL
apps/core-api/src/auth/auth.service.ts
  the shared sign-in tail extracted by the dependency brief, which this flow calls
apps/core-api/src/auth/auth.controller.ts
  throttling and pipe conventions
apps/core-api/.env.example
  INSTAGRAM_REDIRECT_URI and APP_PUBLIC_URL — the pattern the Google variables follow
apps/pwa/src/components/auth/auth.component.modal.tsx
  the panel that gains the Google button
apps/pwa/src/messages/fa.json
  the `login` namespace
```

**Task-specific invariants.**

- The redirect URI is one fixed absolute URL on the API origin, exactly as
  `INSTAGRAM_REDIRECT_URI` is. Google matches it exactly, and
  `docs/tasks/2026-08-21-localized-domain-routing.md` will later put the website on two
  language hostnames — a redirect URI derived from the requesting host would break the day
  that lands, which is precisely why `2026-08-21-instagram-oauth-domain-return.md` exists.
- `state` is server-side, single-use and unguessable. The browser reaches Google by
  navigation and cannot carry a JWT, so nothing in the callback query string is trusted.
- Accept an identity only when Google reports `email_verified === true`. An unverified
  Google email is an unproven claim to an address that may already be someone's account.
- The Google `access_token` and `id_token` are used once, server-side, and never stored,
  logged, redirected, or returned to the browser. This flow needs no long-lived Google
  token — unlike Instagram, there is nothing to call later.
- Add no new production dependency. The exchange is two HTTPS calls through the existing
  `HttpService`.

## 1. Outcome

A visitor clicks "Continue with Google" on `/login`, approves at Google, and returns signed
in to the panel, holding the same tokens any other sign-in issues. If their verified Google
address already identifies an account, they land in it; otherwise a new account is created
with that address.

## 2. Evidence and reason

Observed: `instagram.oauth.service.ts` already implements this exact dance correctly in this
codebase — `crypto.randomBytes(32)` state written to the cache under a prefix with a 600s
TTL, `consumeState` deleting on read so a replayed callback resolves to `null`, and identity
taken from `/me` rather than the token response. Reimplementing any of that differently would
leave two OAuth idioms in one repository.

Observed: `INSTAGRAM_REDIRECT_URI` is a fixed absolute URL on the API origin
(`https://veravoy.com/api/v1/instagram/oauth/callback`) and the callback redirects the
browser out to `APP_PUBLIC_URL`. That split — fixed provider-facing URL, configurable
user-facing return — is what makes the flow survive a change of website hostname.

Observed: after the dependency brief, `AuthService` owns one shared tail that finds or
creates the user, records the locale, claims pending agency invitations and mints tokens.
Google sign-in that did not call it would silently drop invitations, which is the specific
bug that made extracting it worthwhile.

Hypothesis, to confirm during implementation: Google's userinfo endpoint
(`https://www.googleapis.com/oauth2/v3/userinfo`) returns `email`, `email_verified`,
`given_name` and `family_name` for the `openid email profile` scopes. Using it avoids
verifying an `id_token` signature and therefore avoids adding `google-auth-library`.

## 3. Decided behavior

**Service.** Add `apps/core-api/src/auth/google.oauth.service.ts`, structured like
`InstagramOAuthService`:

- `createAuthorizeUrl(state)` — writes a single-use token to the cache under a
  `google-oauth-state` prefix with a 600s TTL and builds the Google authorize URL with
  `client_id`, the fixed `redirect_uri`, `response_type=code`,
  `scope=openid email profile`, `state`, and `prompt=select_account`.
- `consumeState(token)` — one-shot read-and-delete.
- `exchangeCode(code)` — POSTs to `https://oauth2.googleapis.com/token`, then GETs
  `https://www.googleapis.com/oauth2/v3/userinfo` with the returned access token, and
  returns `{ email, emailVerified, firstName, lastName }`.

The cached state carries the negotiated locale and the validated post-login redirect path, so
the callback can return the visitor to the right language and destination without trusting a
query parameter.

**Endpoints.** On `AuthController`:

- `GET /auth/google/authorize` — public, returns `{ url }`, accepts an optional `locale` and
  an optional relative `redirect` path. Reject any `redirect` that is not a same-site
  relative path.
- `GET /auth/google/callback` — public, consumes the state, exchanges the code, and redirects
  the browser to `APP_PUBLIC_URL` with the issued tokens delivered the way the PWA already
  receives them from the Instagram callback. Follow whatever `instagram.oauth.controller.ts`
  does at its redirect for consistency; do not invent a second convention.

Both are throttled like the other unauthenticated auth endpoints. Every failure path —
missing or replayed state, Google error, unverified email — redirects back to `/login` with
an error code the panel can render, and never surfaces a raw provider message.

**Identity, with no account linking.** Founder decision, 2026-08-27: v1 does not link
accounts.

- Verified Google email matches an existing `UserEntity.email` → sign that user in. This is
  the same identity, not a link.
- No match → create a new account with that email and `emailVerifiedAt` set to now, plus
  `firstName` / `lastName` when Google supplies them and the fields are empty.
- A phone-only account for the same human is **not** found, not merged and not offered. Two
  accounts result, and that is the accepted v1 behavior.
- `email_verified !== true` → refuse and redirect to `/login` with an error code. Do not
  create an account.

Both branches then run the shared sign-in tail, so invitations are claimed and the locale is
recorded exactly as on the other paths.

**Frontend.** Add a "Continue with Google" button above the channel control in
`auth.component.modal.tsx`, with a divider between it and the code-based options. It calls
`GET /auth/google/authorize` and performs a full-page navigation to the returned URL —
not a fetch, not a popup. Add `login.google.*` copy to `fa.json` then `en.json`, including a
rendered message for each error code the callback can return.

**Environment.** Add `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `GOOGLE_REDIRECT_URI` to
`apps/core-api/.env.example` with placeholder values, in the style of the Instagram block and
carrying the same warning about exact matching.

## 4. Scope

**In:**

- `apps/core-api/src/auth/google.oauth.service.ts` — new.
- `apps/core-api/src/auth/auth.controller.ts` — the two endpoints.
- `apps/core-api/src/auth/auth.module.ts` — `HttpModule`, the new provider.
- `apps/core-api/.env.example` — the Google block.
- `apps/pwa/src/components/auth/auth.component.modal.tsx` — the button and error rendering.
- `apps/pwa/src/components/auth/auth.api.client.ts` — the authorize call.
- `apps/pwa/src/messages/fa.json` then `en.json` — `login.google.*`.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Linking Google to an existing phone account, and merging two rows for one human | Founder decision 2026-08-27: no account linking in v1. It needs a verified-ownership flow and a merge story for agency membership, tours and notifications |
| Any other identity provider | No approved scope |
| Storing or refreshing Google tokens | Nothing calls Google after sign-in |
| Google One Tap, and any client-side credential flow | The server-side exchange is the codebase's existing idiom |
| Changing `INSTAGRAM_REDIRECT_URI` or touching the parked domain-routing briefs | Independent work with its own hand-off |
| Profile-picture import from Google | `profilePicture` is storage-backed; importing a remote URL crosses into the storage module |

## 5. Decisions and blockers

**Blocked on:** a Google Cloud OAuth 2.0 Web client existing, with
`GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` in `apps/core-api/.env` and the exact
`GOOGLE_REDIRECT_URI` registered as an authorised redirect URI in that client.

Founder-owned, like the Meta app credentials. Without it the flow cannot be exercised even
once, so the verification bar below is unreachable. Move this row to `ready` when the
credentials are in place.

Recommended value for the redirect URI, matching `INSTAGRAM_REDIRECT_URI`:
`https://veravoy.com/api/v1/auth/google/callback`. Register the devcontainer equivalent as a
second authorised URI if local verification needs one.

## 6. Verification bar

- From `/fa/login`, clicking "Continue with Google" performs a full-page navigation to
  `accounts.google.com`. Completing consent returns the browser to the panel signed in, on
  `/dashboard`, with a working access token — prove it by loading a route behind
  `JwtAuthGuard`.
- The account created on first sign-in carries the Google email, a non-null `emailVerifiedAt`
  and the `user` role. Signing in a second time reuses that row and creates no duplicate.
- An account already identified by that email — create one first through email OTP sign-in —
  is signed into rather than duplicated.
- Replaying a used callback URL is refused and redirects to `/login` with an error, creating
  no session and no row.
- Tampering with `state` is refused the same way.
- The tokens never appear in a server log line.
- `/en/login` renders the button and its error copy in English.
- `pnpm --filter core-api lint` and `pnpm --filter pwa lint` pass.

Use a Google account you control. Do not register the OAuth client, change its settings, or
alter DNS as part of this task.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | `apps/core-api/src/auth/README.md` — its "Future Enhancements" section lists social login as unbuilt, and its overview describes OTP as the only method. A new engine doc is not warranted; the auth README is the owning surface |
| Milestone status, blocker, or next step | `docs/e2-state.md` only if a stated next step changes |
| Product scope, priority, or gate | `docs/product/mvp.md` E4-1 — extend its scope line if the founder treats Google sign-in as a scope change |
