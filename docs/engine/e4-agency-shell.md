# E4 Agency Shell — Architecture & Decisions of Record

Scope: backlog item **E4-1** (agency signup/login, profile, Instagram connect). Companion
to `docs/product/mvp.md` §3 (E4 backlog) and `docs/README.md` (phase-0a ordering). Status
lives in `docs/e2-state.md` — E4-1 is thread 2 of the minimum reviewable product, between
the public pages (`engine/e7-public-site.md`) and the post planner (E2-M5).

The shell is the planner's infrastructure: the planner is a screen inside a logged-in
agency dashboard with a connected account. This doc records how that dashboard, that
account link, and the door into both are built.

**This document covers product requirements and implementation only.** Deployment,
hosting, provider migrations and release operations are out of scope here and are not the
implementing agent's concern — if a task turns out to need one of those, note it and keep
building the product around it.

## 1. Who the shell is for

**The agency owner** — Persian, RTL, phone-first, non-technical. They are not looking for
a dashboard; they want their Instagram working for them. Everything below follows from
that: no jargon, no configuration screens, and never a state the user can't act on.

**What the shell answers, in this fixed order:** who am I here → is my Instagram connected
and healthy → what do I do next. That ordering *is* the information architecture, and it
is why the front door is a checklist rather than a set of stat tiles.

## 2. Decisions of record

### 2.1 The agency is owned by one account; activation is never self-served

`AgencyEntity.owner` is a nullable link to `UserEntity` — nullable because E1 already
created agencies admin-side, before self-signup existed. One owner per agency is right at
3–5 founding agencies; team membership is post-MVP (§6).

New agencies start `PENDING`, and only `ACTIVE` agencies' tours are listed publicly
(`e7-public-site.md` §2). Activation stays an internal onboarding decision. **But the shell
states the consequence** — a pending agency is told its tours aren't public yet, rather
than discovering it as a bug.

### 2.2 The agency's own surface is a different door, not relaxed guards

`agency.me.controller.ts` (`/agencies/me`) is scoped to the caller and never addressable
by id; `AgencyController` stays admin-only. Same reasoning as the public tour controller:
an agency-facing endpoint must be *incapable* of reaching another agency's row or our
internal fields (`notes` is our record about them, and is not in the response DTO).
Registered ahead of the admin controller so `/agencies/me` matches before `/agencies/:id`.

### 2.3 OAuth starts as JSON-then-navigate, with a single-use `state`

A browser redirect cannot carry a JWT, and a token in a query string leaks into logs and
referrers. So:

1. `POST /instagram/oauth/authorize-url` (authenticated) mints an unguessable, single-use,
   cache-stored `state` carrying `{agencyId, userId}` — the same pattern `auth.service.ts`
   already uses for phone-verification tokens — and returns the authorize URL.
2. The panel navigates the browser to Meta.
3. `GET /instagram/oauth/callback` (public — Meta calls it) resolves the agency **from the
   state**, never from anything the caller supplies, and consumes it whatever the outcome.

The callback path is unchanged from the M0 spike because it is registered in the Meta app
settings; changing it would need a dashboard change too.

**The callback redirects back into the panel** (`APP_PUBLIC_URL/dashboard/instagram?result=…`)
with a machine-readable outcome that the frontend words. The spike returned a JSON blob,
which both stranded the user outside the product and printed the long-lived token into the
response body and the logs.

### 2.4 Tokens are encrypted, and the system fails closed without a key

`TokenCipherService` (`src/libs/crypto/`, AES-256-GCM, `TOKEN_ENCRYPTION_KEY`) is the first
place we hold a credential on someone else's behalf. With no usable key, `authorize-url`
refuses **before** sending anyone to Meta — coming back with a token we cannot store would
burn the grant and strand the agency mid-flow. A misconfigured server breaks loudly rather
than persisting a plaintext credential quietly. Rotating the key forces every agency to
reconnect, which the panel surfaces as an expired connection.

### 2.5 One connected account per agency — a safety property, not a simplification

This API variant has **no delete-media endpoint** (`e2-state.md`), so publishing to the
wrong account cannot be undone. Therefore:

- One connected account per agency; connecting a different one revokes the previous link
  and logs the switch.
- An account already live under **another** agency is refused (409 → `account_taken`)
  rather than silently moved — both parties would otherwise think they own it.
- The connected `@username` is visible on the home screen and wherever an action can reach
  Instagram. M5's planner inherits the pattern.

### 2.6 The OAuth grant is the consent record

Connecting upserts the agency's `AgencyChannelEntity` of type `instagram` with
`optIn`/`consentAt` stamped from the grant (`e2-engagement-agent.md` §4), and the account
row links to it. Consequence worth knowing: connecting also fills the agency's public
Instagram handle — the same field the public tour cards read.

### 2.7 Every step on the checklist must be completable

The home screen is an activation checklist (Stripe's "activate your account", Shopify's
setup guide). Exactly one step is *current* — the first unfinished one — and it is the only
one wearing a primary button, so there is never a question about where to click.

Work that isn't built yet — the planner, the inbox — lives in a "what's next" card marked
*به‌زودی*, never as a step that can never be ticked. A permanently unfinishable checklist
reads as a broken promise.

### 2.8 Token expiry is stated before it bites

Long-lived tokens last ~60 days. A silently expired token is a scheduled post that fails at
9am with no explanation. Expiry is derived at read time (a token that elapsed an hour ago
is expired whether or not a job has run), shown as a relative countdown, and flips to a
warning under 7 days with a one-click reconnect. Scopes are compared against the current
request list, so a connection that predates a new scope is told to reconnect.

## 3. Surfaces

| Route | Job | Content |
|---|---|---|
| `/dashboard` | The front door | Agency name + status, activation checklist with live state (connected `@handle`, warnings), "what's next" card for the planner and inbox. |
| `/dashboard/agency` | Agency identity | Name, contact phone, licence number; status band explaining what `pending` means. One form for create and edit. |
| `/dashboard/instagram` | The connection | Connect / reconnect / disconnect, health line, expiry, scope count, account-safety explainer. Handles the `?result=` return from the callback. |

Sidebar is regrouped into **آژانس شما** (dashboard, agency, instagram) / **مدیریت**
(admin-only) / **حساب** (profile, notifications). AI chat and AI tasks became admin-only —
they are internal tooling, and offering them to an agency invites the question of what they
have to do with Instagram.

## 4. Backend build surface

- `src/libs/crypto/` — `TokenCipherService` + global `CryptoModule`.
- `src/agency/` — `owner` on the entity; `agency.me.controller.ts`; `dtos/agency-me.dto.ts`
  (whitelist projection); service methods `findByOwner` / `createForOwner` /
  `updateForOwner` / `recordInstagramChannel`.
- `src/instagram/` — `instagram-account.entity.ts`, `instagram.constants.ts`,
  `instagram.account.service.ts` (connect/disconnect/token read),
  `instagram.account.controller.ts`, `instagram.oauth.service.ts` (state + exchange),
  rewritten `instagram.oauth.controller.ts`, response DTO in `dtos/`.
- `src/auth/` — throttles on the OTP endpoints (5/min send, 10/min verify). The app
  registers `ThrottlerModule` but wires no global guard, so unauthenticated endpoints
  declare their own, as the public tour controller does.

**Platform ids stay strings end to end.** Instagram ids exceed `Number.MAX_SAFE_INTEGER`
and `JSON.parse` rounds them; identity comes from `GET /me` (strings), never from the token
response's unquoted `user_id`, and `ig_user_id` is a varchar column.

### Authorization fix found while building this

`RolesGuard` read role metadata from the **handler only**, so every controller declaring
`@Roles(Role.ADMIN)` once at class level was enforcing nothing: any authenticated user
could read admin agencies (with `notes` and `licenceNumber`), admin tours (with `raw`,
`sourceUrl`, fingerprints — exactly what E7's whitelist projection exists to protect),
crawl targets, schedules, metrics and recipes. Harmless while every account belonged to an
admin; **live the moment E4-1 gave agencies their own accounts.** Now
`getAllAndOverride([handler, class])`. Verified: admin unchanged (200), agency account 403,
own-agency and public surfaces unaffected.

The M0 publish spike was also unguarded — anyone who found the route could post to the
connected account. It is admin-only now, pending M5 replacing it.

## 5. Frontend build surface

Two new domains under `src/app/dashboard/` (`agency/`, `instagram/`) following the standard
conventions — `*.types.ts`, `*.api.ts` with SWR helpers, `*.component.*.tsx`, `DataView`
for async state — plus `dashboard.component.setup-checklist.tsx` in the shared dashboard
shell.

- Both `/agencies/me` and `/instagram/account` return **envelopes**
  (`{agency: … | null}`, `{connected, account}`) rather than bare `null`, so "not set up
  yet" is an ordinary rendered state rather than a `DataView` empty branch.
- Callback outcomes are codes, not messages: `instagram.types.ts` owns the Persian wording,
  the `?result=` parameter is consumed once and stripped so a refresh can't replay a stale
  toast.

## 6. What was deferred, and the order to pick it up

The slice was chosen as the one continuous journey that proves the design and unblocks M5:
*log in → land somewhere that tells you where you stand → connect Instagram for real → see
it persisted, named and healthy.*

| # | Deferred | Why it was safe to defer | Pick up when |
|---|---|---|---|
| 1 | **Token refresh job** (repeatable BullMQ, refresh before 60d) | The panel surfaces expiry honestly and reconnect works | With M5's publish queue — a scheduled post is what makes silent expiry expensive |
| 2 | **Deauthorize + data-deletion callbacks** | Would have to delete conversation records that don't exist yet | E2-M1, alongside the conversation store |
| 3 | **Publish path on the stored token** | M5 owns publishing; the token and `getAccessToken()` are ready for it | E2-M5, first thing |
| 4 | **Team members / invites** | One owner is right at 3–5 founding agencies | Phase 1, when an agency asks |
| 5 | **Licence verification + activation workflow** | Activation is an internal decision, and `PENDING` is explained in the UI | **Now specced as E4-9** (§9) — before founding-agency onboarding |
| 6 | **E4-4 my-tours (agency-scoped), E4-5 leads report** | Separate backlog items | After the planner ships |
| 7 | **Separate signup screen** | OTP login already provisions the user; the checklist is the onboarding | Probably never — revisit only with real drop-off data |

## 7. Verified

Against the dev server:

- OTP login issues a JWT (in development the code is logged to the server console rather
  than sent by SMS), and `/agencies/me` returns the caller's agency with no internal fields.
- `/instagram/account` returns the disconnected envelope; `authorize-url` returns an
  Instagram URL carrying all five scopes and a state; disconnect with nothing connected
  returns a Persian 404.
- Callback: denial → `?result=denied`; unknown state → `?result=invalid_state`; **state is
  single-use** — a replayed callback resolves to `invalid_state` on the second attempt.
- OTP throttle: 5 sends pass, the 6th is 429.
- Guard fix: admin 200 / agency account 403 on `/agencies` and `/tours`, own-agency and
  public endpoints unaffected.
- Both apps lint clean (type-check included); migrations auto-generated with `ig_user_id`
  as varchar.

**Not verified, and only a human can:** the live token exchange, which needs a real
authorize on a real Instagram account.

## 8. Open product questions

- **Does the agency owner need a distinct role?** Everything is scoped by the `owner` link
  and the new routes are role-free, which avoided a role-switching UX problem entirely.
  Revisit with team membership (§6 #4).
- **Where does the site scorecard live?** `agency-site-standards.md` wants the Tier-0
  result and Tier-1 score stored on the agency record. Open: JSON on
  `AgencyChannelEntity`, or its own entity with history. That doc's lean — JSON on the
  channel until it needs querying — is the default unless E4-9 finds otherwise.

## 9. Next slice: website channel + activation (E4-8 / E4-9)

E4-1 delivered the agency's own door, but left the seam to the tour engine open. Recorded
here 2026-08-05; backlog rows in `docs/product/mvp.md` §3.

### 9.1 The gap

A crawled tour reaches the platform through a chain:

```
Agency → AgencyChannel(website, optIn, crawlTarget) → CrawlTarget(siteKey=agency-site)
       → validated + active ExtractionRecipe → CrawlSchedule
```

Three links are missing for a self-registered agency:

1. **Onboarding never asks for a website.** `UpsertMyAgencyDto` is name / phone /
   licence, so an agency that signs itself up has no `website` channel and the engine
   never learns its site exists.
2. **Activation has no surface.** `PENDING → ACTIVE` is only reachable as
   `PATCH /agencies/:id` on the admin API, and nothing records why it was granted —
   while that same flag gates public listing (`e7-public-site.md` §2).
3. **The two agency-creation paths don't meet.** The crawler dashboard's "add test
   target" wizard mints its *own* agency + channel + target (E1-9 dogfooding, the
   dashboard form of `tools/seed-pilot.ts`). Nothing can attach a crawl target to an
   agency that registered itself.

### 9.2 Requirements

**A website is optional, and stays optional.** The Instagram half of the product —
planner and engagement agent — works with no site at all, and tours can be entered
manually (E1-6). Requiring a site would gate onboarding on the slowest input we don't
control. This matches `discovery/agency-site-standards.md`, where a Tier-0 failure
rejects *the website channel*, never the agency.

- **Ask at onboarding, promise nothing.** Onboarding is the cheapest moment to capture
  the URL, but submitting one must not imply tours will appear — it enters a review
  queue, and the agency is told that.
- **Crawl consent is a separate, explicit act** from supplying a URL (Invariant 3;
  `TourSink` refuses ingest without `consentAt`).
- **Activation and crawl setup are decoupled.** An agency can be `ACTIVE` and useful with
  Instagram connected and tours entered by hand. Coupling activation to a working crawl
  would block it on recipe authoring, the slowest step in the chain.
- **Activation records its evidence** — the Tier-0 checklist outcome and a note, against
  the agency record. Today nothing captures why.
- **Recipe authoring stays a developer task.** M4 (AI recipe generation) is cut from MVP,
  so recipes are hand-written DSL validated through the M3 harness. E4-9 makes the queue
  visible and the linkage possible; it does **not** author recipes. Correct at 3–5
  founding agencies — do not build a recipe-authoring UI.
- **No website ⇒ manual entry, not a site build.** Building agency sites is E9 /
  E7-3, parked in `mvp.md` §5, and is the shape of the services-company trap the overview
  names as a paid-for lesson. A Tier-0 failure is a sales lead for later, not MVP scope.

### 9.3 What we need

- **E4-8 — website channel in onboarding.** Extend the agency upsert with an optional
  site URL plus an explicit crawl-consent flag; persist as the agency's
  `AgencyChannelEntity` of type `website` with `optIn`/`consentAt`, the same shape the
  Instagram grant already writes (§2.6). Submission is the completable action; listing is
  not promised (§2.7).
- **E4-9 — admin review & activation.** An admin-scoped surface over pending agencies
  exposing contact, licence, website channel and connection state; activate/suspend
  writing status plus the reason and Tier-0 outcome. Reuses the existing admin
  `AgencyController`; the agency-facing `/agencies/me` is untouched.
- **E1 linkage.** Allow a crawl target to attach to an **existing** agency channel.
  `CreateAgencyChannelDto` already carries `crawlTargetId` for creation, so this is
  mostly letting the crawler side select an existing agency instead of creating one.

### 9.4 Sequencing

Neither item blocks **E2-M5** — the planner needs a connected Instagram, not a crawl.
E4-9 does block onboarding real founding agencies, and therefore the "replace dev rows
with real tours" launch gate in `e7-public-site.md` §2. So: E4-9 before founding-agency
onboarding, E4-8 alongside it.
