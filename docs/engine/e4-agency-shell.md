# E4 Agency Shell — Architecture & Decisions of Record

Scope: **E4-1** (signup/login, profile, Instagram connect), **E4-8** (website channel),
**E4-9** (admin review & activation). Companion to `docs/product/mvp.md` §3 (E4 backlog)
and `docs/README.md` (phase-0a ordering). Living status: `docs/e2-state.md`.

The shell is the planner's infrastructure: the planner is a screen inside a logged-in
agency dashboard with a connected account. This doc records how that dashboard, the
Instagram link, the website channel, and admin activation are built.

**Covers product requirements and implementation only.** Deployment, hosting, provider
migrations and release operations are out of scope — if a task turns out to need one, note
it and keep building the product around it.

## 1. Who this is for

**The agency owner** — Persian, RTL, phone-first, non-technical. They are not looking for a
dashboard; they want their Instagram working for them. No jargon, no configuration screens,
never a state the user can't act on. The shell answers three questions in a fixed order —
who am I here → is my Instagram connected and healthy → what do I do next — which is why the
front door is a checklist, not stat tiles.

**The internal operator**, for the admin-only review surface (§2.5): who is waiting to be
activated, and on what evidence.

## 2. Decisions of record

### 2.1 Agency ownership & activation

- `AgencyEntity.owner` is a nullable `UserEntity` link — nullable because E1 created
  agencies admin-side, before self-signup existed. One owner per agency at 3–5 founding
  agencies; team membership is post-MVP (§4).
- `agency.me.controller.ts` (`/agencies/me`) is scoped to the caller and never addressable
  by id; `AgencyController` stays admin-only — same reasoning as the public tour
  controller, a different door rather than conditional guards on one door. Registered
  ahead of the admin controller so `/agencies/me` matches before `/agencies/:id`.
- New agencies start `PENDING`; only `ACTIVE` agencies' tours are listed publicly
  (`e7-public-site.md` §2). Activation is never self-served, but the shell states the
  consequence — a pending agency is told its tours aren't public, not left to discover it.
- **Activation requires a reason, on its own route.** `PATCH /agencies/:id/status`
  (admin), restricted to `active`/`suspended` — `pending` is an initial state, not
  somewhere an operator moves an agency back to. A generic `PATCH /agencies/:id` couldn't
  make `reason` mandatory, which is the whole point (nothing recorded *why* before this).
  Writes `statusReason` / `statusChangedAt` / `statusChangedBy` on the entity.
  `statusChangedBy` renders name-or-phone — `UserEntity.name` is a getter that's
  `undefined` for a user with no first/last name (the bootstrap admin, for one).
- `GET /agencies` (admin) carries the review projection — website + Instagram connection
  state per agency, optional `?status=` filter — but stays **additive**: the tour and
  crawler dashboards read the same route for their agency pickers.

### 2.2 Instagram connection

- **OAuth is JSON-then-navigate with a single-use `state`.** A redirect can't carry a JWT,
  and a token in a query string leaks into logs/referrers. `POST
  /instagram/oauth/authorize-url` (authenticated) mints an unguessable, cache-stored
  `state` carrying `{agencyId, userId}` — the same pattern as phone-verification tokens —
  and returns the authorize URL; the panel navigates the browser to Meta;
  `GET /instagram/oauth/callback` (public) resolves the agency **from the state**, never
  from the caller, and consumes it whatever the outcome. Callback redirects back into the
  panel (`?result=…`) with a machine-readable code — the spike's JSON blob stranded the
  user and printed the long-lived token into the response and logs.
- **Tokens are encrypted, and the system fails closed without a key.**
  `TokenCipherService` (`src/libs/crypto/`, AES-256-GCM, `TOKEN_ENCRYPTION_KEY`).
  `authorize-url` refuses **before** sending anyone to Meta if the key is unusable —
  coming back with a token we can't store would burn the grant. Rotating the key forces
  every agency to reconnect, surfaced as an expired connection.
- **One connected account per agency — a safety property.** This API variant has no
  delete-media endpoint, so publishing to the wrong account can't be undone. Connecting a
  different account revokes the previous link; an account already live under *another*
  agency is refused (409 `account_taken`) rather than silently moved.
- **The OAuth grant is the consent record.** Connecting upserts the agency's `instagram`
  `AgencyChannelEntity` with `optIn`/`consentAt` stamped from the grant, and fills the
  agency's public Instagram handle — the same field the public tour cards read.
- **Expiry is stated before it bites.** ~60-day tokens; derived at read time (not by a
  job), shown as a relative countdown, warning under 7 days with one-click reconnect.
  Scopes are diffed against the current request list — a connection predating a new scope
  is told to reconnect.

### 2.3 Setup checklist

Home screen is an activation checklist (Stripe/Shopify pattern). Exactly one step is
*current* (the first unfinished one) and wears the only primary button. **Every step must
be completable** — work not built yet (planner, inbox) lives in a "به‌زودی" card below the
checklist, never as an unfinishable step. This is why the website channel (§2.4) is a card
beside the checklist, not a step in it: it's optional and stays optional, so a step for it
could never be ticked by an agency without a site.

### 2.4 Website channel (E4-8)

A website URL collapses three things that must stay separate: (1) we know the address —
channel `address`; (2) we may read tours from it — `optIn`/`consentAt`, granted by the
agency as **its own act**; (3) we actually crawl it — Tier-0 pass + hand-written recipe +
schedule, ours, later, maybe never. Unlike Instagram, typing an address is not a consent
ceremony, so (2) is never bundled into (1).

- **Asked at signup, managed on its own surface after.** The agency-creation form carries
  an optional site URL + consent — one deliberate act. After that it moves to
  `/dashboard/website` with its own endpoints (`PUT`/`DELETE /agencies/me/website`), so a
  later "fix my phone number" save can never re-affirm or withdraw consent as a side
  effect. `whitelist: true` on `PUT /agencies/me` strips website fields — enforced, not
  conventional.
- **No new entity.** Reuses `AgencyChannelEntity` (type `website`) — the shape
  `seed-pilot.ts` and the crawler wizard already write, which is what makes E1 linkage a
  plain `PATCH /agencies/channels/:id {crawlTargetId}`.
- **Consent is stamped on transitions, not on every save:** first grant stamps
  `consentAt`; withdrawal clears `optIn` but **keeps** `consentAt` (audit trail — and
  `tour.sink.ts:115` gates ingestion on `optIn`, so withdrawal genuinely stops it); a
  changed address while consented **re-stamps** `consentAt` (consent is per site); same
  address + already consented is a no-op.
- **A changed address never moves a linked crawl target** — following agency input would
  let them re-aim a running crawler at any host. A stale link just stops producing
  updates; re-linking is an admin action.
- **Deleting a linked website is refused (409)** — tours have been ingested under that
  consent record. Withdrawing consent (the real stop button) always works regardless.
- **The crawler side links an existing channel; it never creates consent.** The "add
  target" wizard has two modes. *آژانس ثبت‌شده* attaches a new target to a self-registered
  agency by `PATCH`ing their **existing** website channel — their `optIn` is a record to
  read, never one the crawler may write on their behalf; an agency without consent is
  listed but disabled, because only they can grant it (from their own panel). *آژانس
  آزمایشی* keeps the old create-everything path (E1-9 dogfooding), honest only because the
  agency being consented for is one we just created. Consent is re-checked at submit, not
  just at render — it can be withdrawn while the modal sits open.
- **Being linked is not the same as having been read.** The panel reports `lastCrawledAt`
  and a tour count separately from `linked`, and the `linked` copy deliberately stops short
  of claiming tours are being read. A card that conflates the two is something the agency
  discovers as a bug days later. (`listChannels` populates `crawlTarget` for this — without
  it `lastCrawledAt` reads `undefined` forever and the card silently lies.)
- **URLs are normalized and contained at the boundary**
  (`src/agency/agency.website-url.ts`): scheme defaulted, host lowercased,
  query/fragment/trailing-slash dropped. Refused: non-http(s) schemes, embedded
  credentials, >255 chars, and every non-public host (`localhost`, IPv4/IPv6 literals,
  `.local`/`.internal`) — this value is later trusted by crawl-target linkage. The panel's
  own check (`looksLikeUrl`) is deliberately looser and only catches the obvious typo
  inline, so the two rules can't drift into contradicting each other.

### 2.5 Admin review & activation (E4-9)

- **Tier-0 assesses the website channel, never the agency, and is never a gate.** §2.4's
  optionality means a mandatory Tier-0 form would block activating a perfectly good
  agency with no site. So: reason is always required; the Tier-0 checklist appears only
  when a website exists; a failing check is *recorded* (`review` JSON on the channel —
  `{tier0, checkedAt}`), never a refusal. Five checks, not six — "recorded opt-in" is
  Tier-0 #1 in `agency-site-standards.md`, but the channel's own `optIn` already answers
  it, so the panel states it as derived rather than asking an operator to re-tick it.
- Storage is split by what each fact is about: the activation reason judges the *agency*
  (on `AgencyEntity`), the Tier-0 outcome judges the *website* (on the channel) — the §3
  lean (JSON until it needs querying) applied.
- `InstagramAccountEntity` is registered in `AgencyModule`'s `forFeature`, not imported
  from `InstagramModule` — that module already depends on this one; importing back would
  cycle. Gives the review query its connection column with no module cycle.

## 3. Surfaces

| Route | Job |
|---|---|
| `/dashboard` | Front door — agency name + status, setup checklist, website status card, "what's next" |
| `/dashboard/agency` | Identity: name, phone, licence. One form for create + edit; website field on create only |
| `/dashboard/instagram` | Connect / reconnect / disconnect, health, expiry, scopes; handles `?result=` |
| `/dashboard/website` | Website channel: add/edit address, toggle crawl consent, review state |
| `/dashboard/agencies` (admin) | Review queue — pending-first, filterable; activate/suspend with a required reason and optional Tier-0 checklist |

Sidebar: **آژانس شما** (dashboard, agency, instagram, website) / **مدیریت** (admin-only:
agencies review, tours, crawler, users, AI chat/tasks) / **حساب** (profile, notifications).

## 4. Backend build surface

- `src/libs/crypto/` — `TokenCipherService` + global `CryptoModule`.
- `src/agency/` —
  - `agency.entity.ts`: `owner`, `status`, `statusReason`/`statusChangedAt`/`statusChangedBy`.
  - `agency-channel.entity.ts`: `optIn`/`consentAt`/`crawlTarget`, `review` (JSON, Tier-0).
  - `agency.website-url.ts` — `normalizeWebsiteUrl` + `IsWebsiteUrl` validator.
  - `agency.service.ts` — self-service: `findByOwner`/`createForOwner`/`updateForOwner`/
    `recordInstagramChannel`/`setWebsiteChannel`/`clearWebsiteChannel`/`countChannelTours`;
    admin: `listForReview` (3 queries, not N+1; `created_at, id` order so ties don't
    reshuffle the queue), `findInstagramAccount`, `changeStatus` (validates before mutating).
    `listChannels` populates `crawlTarget`.
  - `agency.me.controller.ts` — `/agencies/me` (+ `/website`), agency-scoped.
  - `agency.controller.ts` — `/agencies` admin CRUD + channels + `GET ?status=` +
    `PATCH :id/status`.
  - `dtos/agency-me.dto.ts` (whitelist projection incl. website), `dtos/agency-review.dto.ts`
    (admin projection incl. `notes`, decision history).
- `src/instagram/` — `instagram-account.entity.ts`, `instagram.constants.ts`,
  `instagram.account.service.ts` (connect/disconnect/token read),
  `instagram.account.controller.ts`, `instagram.oauth.service.ts` (state + exchange),
  `instagram.oauth.controller.ts`, response DTOs in `dtos/`.
- `src/auth/` — throttles on OTP endpoints (5/min send, 10/min verify); no global guard, so
  unauthenticated endpoints declare their own, as the public tour controller does.

**Platform ids stay strings end to end.** Instagram ids exceed `Number.MAX_SAFE_INTEGER`
and `JSON.parse` rounds them; identity comes from `GET /me` (strings), never the token
response's unquoted `user_id`; `ig_user_id` is a varchar column.

**Authorization fix found while building E4-1:** `RolesGuard` read role metadata from the
handler only, so every controller declaring `@Roles(Role.ADMIN)` at class level enforced
nothing — any authenticated user could read admin agencies/tours/crawl targets/schedules.
Fixed with `getAllAndOverride([handler, class])`; verify any new guard against a non-admin
token, not by reading the decorator.

## 5. Frontend build surface

Domains under `src/app/dashboard/`: `agency/`, `instagram/`, `website/`, `agencies/`
(admin) — standard conventions (`*.types.ts`, `*.api.ts` with SWR helpers,
`*.component.*.tsx`, `DataView`), plus `dashboard.component.setup-checklist.tsx` in the
shared shell.

- `/agencies/me` and `/instagram/account` return **envelopes**
  (`{agency: … | null}`, `{connected, account}`), so "not set up yet" is an ordinary
  rendered state, not a `DataView` empty branch.
- Codes on the server, Persian wording in the panel — the split used by the Instagram
  `?result=` callback, the website's `websiteState()`, and the Tier-0 checklist labels.
- `website/website.types.ts` derives `none` / `awaiting-consent` / `in-review` / `linked`
  / `paused` from the server's `{crawlConsent, linked}` facts.
- `agencies/` review modal orders the way the question is actually answered: who are they
  → what did they give us → what did we decide last time → what now. Opens on the pending
  filter by default.
- `crawler/crawler.component.add-target-modal.tsx` — two-mode wizard (§2.4). `linkBlocker()`
  in `crawler.types.ts` is the single place that decides whether an agency can be attached
  to, so the picker's disabled state and the submit-time re-check can't disagree.

## 6. Deferred, in pick-up order

| Deferred | Why safe to defer | Pick up when |
|---|---|---|
| Token refresh job (repeatable BullMQ, refresh before 60d) | Panel surfaces expiry honestly; reconnect works | With M5's publish queue |
| Deauthorize + data-deletion callbacks | No conversation records exist yet to delete | E2-M1, alongside the conversation store |
| Publish path on the stored token | M5 owns publishing; token + `getAccessToken()` are ready | E2-M5, first thing |
| Team members / invites | One owner is right at 3–5 founding agencies | Phase 1, when an agency asks |
| E4-4 my-tours (agency-scoped), E4-5 leads report | Separate backlog items | After the planner ships |
| Tier-1 scorecard | "Waived at start" in `agency-site-standards.md`; no repair loop yet to feed it | With M5's repair loop |
| Showing the agency its Tier-0 result | A failure is "a lead, not a dead end" (standards doc) — wording is a sales decision | When someone actually fails Tier-0 |
| Notifying an agency of activation, or of their first successful crawl | No event to fire on; 3–5 agencies is a phone call | Phase 1, with more agencies |
| Crawl *health* on the website card (failures, staleness) | Last-crawl time + tour count answer the agency's actual question; a failing crawl is an operator problem, and `lastError` is our internal detail | If agencies start asking why a count stopped moving |
| Auto-creating a `CrawlTarget` on submit | Recipe authoring stays a dev task; a recipeless target is noise | Probably never — revisit only if M4 lands |
| Editing `notes` from the review modal | Read-only there; generic `PATCH /agencies/:id` already edits it | If the queue becomes where notes get written |
| Separate signup screen | OTP login + the checklist already *is* onboarding | Probably never — only with real drop-off data |
| Pagination on the review queue | Five agencies | Well past phase 1 |

## 7. Verification status

E4-1/E4-8/E4-9 are lint-clean (type-check included) and verified against the dev server:
OTP login, OAuth state single-use + callback outcomes, guard fix (admin 200 / agency 403),
all five website-consent transitions, URL rejection (localhost/private IPs/bad schemes),
delete-guard on a linked website, the review queue's filter + projection, status-change
validation (reason required, `pending` not a target, Tier-0 needs a website, invalid
requests leave state untouched), and admin/non-admin isolation on every admin route.

The E1 seam end to end: an agency signs up with a site + consent → the crawler wizard lists
it as linkable (one without consent listed but blocked, and every agency without a site
blocked) → a target is created and linked to their **existing** channel → the agency's own
card flips to `linked`, and after a crawl reports its time and tour count. The
`lastCrawledAt` path was checked against a *simulated completed crawl*, because
linked-but-never-run and a broken `populate` look identical from the outside.

**Not verified, and only a human can:** the live Instagram token exchange — needs a real
authorize on a real Instagram account.

## 8. Open questions

- **Does the agency owner need a distinct role?** Everything is scoped by `owner`, and the
  new routes are role-free — avoided a role-switching UX problem entirely. Revisit with
  team membership (§6).
- **Does an agency ever need more than one website channel?** `findChannel(agencyId,
  type)` assumes one per type, as Instagram does. Fine at 3–5 agencies; revisit if a
  founding agency arrives with two brands.
- **Does a suspended agency's data stop flowing?** Suspension blocks public listing, but a
  linked crawl keeps ingesting and a connected Instagram keeps publishing. Probably
  right — suspension is commercial, consent is not — but untested; decide before the
  first real suspension.
- **Should activation require an Instagram connection or a licence?** Neither is enforced
  today; both are shown as chips and left to the operator's judgement. Correct at 3–5
  agencies; a hard rule would need a real reason to add it.
