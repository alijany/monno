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

### 2.6 Website review as a state (E4-10)

§2.5 got the *storage* right — Tier-0 lives on the channel, because that is what it judges
— but not the *lifecycle*: the only writer was `PATCH /agencies/:id/status`. Three things
followed, and they are the reason this section exists.

- An agency that was already `active` could not be reviewed at all. The panel hid the
  activate button once active (correctly), and with it the only door to Tier-0.
- An address changed after a decision kept the old approval. `setWebsiteChannel` reasoned
  carefully about not moving `crawlTarget` and never asked the same question of `review`.
- Nothing ever *asked* for a review. Meanwhile `/dashboard/website` told the agency
  «همکاران ما سایت را بررسی می‌کنند» — a state inferred from `crawlConsent && !linked`,
  which is the absence of a crawl target wearing the name of a review. A promise with no
  inbox behind it.

**The move: promote the review from evidence to state, owned by the channel.** The missing
thing was never a screen — it was an object. No row anywhere meant "this address awaits a
human". Screens can be built on objects; they cannot be built on absences.

- **`reviewStatus` is a column, `review` stays JSON.** The §8 lean says JSON until it needs
  querying, and the queue *is* that query. `reviewedAt`/`reviewedBy`/`reviewNote` join it;
  `review.checkedAt` carries the same instant so the evidence blob stays self-describing.
- **The trigger is data, not a job.** A changed address clears the decision and its
  evidence and returns the channel to `pending`. The work item is created by the same write
  that creates the need for it, so the operator's inbox cannot drift from what agencies have
  done — nothing to schedule, nothing to replay, nothing to backfill after an outage.
- **Both doors onto that invariant reset.** The agency's `PUT /agencies/me/website` and the
  admin `PATCH /agencies/channels/:id` share one private `resetWebsiteReview` — an approval
  that survived a move would point at a host nobody has opened.
- **`PATCH /agencies/channels/:id/review` is its own door**, and `tier0` has left
  `ChangeAgencyStatusDto`. Exactly the split that already separates `PUT /agencies/me/website`
  from `PUT /agencies/me`: a decision that must be deliberate cannot be a side effect of
  another request. Old clients that still send `tier0` on a status change have it stripped by
  `whitelist` — silently ignored rather than rejected, and verified to leave the review alone.
- **Tier-0 is required to approve, optional to reject; a note is required to reject,
  optional to approve.** Approving asserts "I opened the site and looked at these five
  things", which cannot be asserted without answering them; rejecting is usually for a
  reason outside the five (parked domain, wrong business), where five forced ticks would be
  theatre — and a rejection is the decision an agency may one day ask about. A *failing*
  check still never blocks anything: §2.5's rule is unchanged.
- **The decision replaces the evidence, never merges with it.** A rejection recorded without
  a checklist clears `review` rather than leaving ticks that describe an older decision.
- **Two queues, one screen, one selection.** `?status=` asks who is waiting to be activated;
  `?websiteReview=` asks which addresses nobody has looked at — and most rows the second
  returns belong to agencies the first calls done. The filter chips are one row with a
  divider, because they are two questions, and an operator on «فعال» must not think they are
  seeing website work.
- **Back-fill assumed acceptance from either trace a human leaves**: a recorded Tier-0
  result, or a crawl target an operator deliberately linked (linking is a decision, and E1
  predates the checklist). `reviewedBy` stays null on those rows — we don't know who
  decided, and the panel says so rather than inventing an author.
- **Migrations must be generated, not hand-written.** `migrations/.snapshot-app.json` is
  committed and is what `createMigration()` diffs against; a hand-written file leaves the
  snapshot stale, so the next boot generates a duplicate and dies on a column collision.
  The workflow is: change entities → boot → commit the generated migration (+ snapshot),
  hand-adding any data statements to that file. This one carries its back-fill that way.

### 2.7 What acceptance gates, and what the agency is told (E4-10, second pass)

§2.6 made the decision exist. This makes it *do* something on both sides of the glass.

- **`reviewStatus` reaches the agency; the evidence never does.** `MyAgencyWebsite` carries
  the position and nothing else — no Tier-0 blob, no `reviewNote`, no reviewer. The
  standards doc calls a failure "a lead, not a dead end", and five red crosses is not how
  that conversation starts.
- **`websiteState` reads the decision instead of guessing.** The old single waiting state
  (`crawlConsent && !linked`) splits into three honest ones: `in-review` (queued, and now
  actually true), `approved` (accepted, waiting on *us*), `needs-coordination` (rejected).
  Precedence is consent → linked → review, and both steps are deliberate: consent first
  because it is the only one the agency can act on, and a state they can change belongs
  ahead of two they can only wait on; `linked` next because it describes what is happening
  to their data, which is their real question — an operator who rejects an already-crawling
  site has made an internal inconsistency, and the agency's card is the wrong place to
  surface it.
- **`approved` promises nothing about timing.** Setup is a hand-written recipe (§9.2), so
  the copy says the review is done and the next step is ours and queued — and points at
  manual entry meanwhile. `needs-coordination` names a next step and the paths that still
  work, never a verdict.
- **Acceptance gates linking, server-side.** `PATCH /agencies/channels/:id` refuses a
  `crawlTargetId` on a website channel that is not `approved` (409). Consent was never
  enough on its own: it answers "may we?", not "can we, and should we point a crawler
  here?". Checked *after* the address block, so a request that moves the address and links
  in one call cannot outrun the reset it triggers — verified, and it leaves no partial
  state. **Unlinking stays unconditional**: stopping must never need permission.
- **`linkBlocker()` gains `not-reviewed` and `website-rejected`** and stays the one place
  the picker and the submit-time re-check agree — but it is no longer the only thing
  standing between an unreviewed URL and a running crawler, which is the point.
- **The wizard's آژانس آزمایشی mode self-accepts.** `addChannel` stamps `approved` when a
  website channel is created *with* its crawl target: the operator is standing up a site
  they chose, for an agency they just invented, and linking is the acceptance decision
  there. This answers §8's open question about test agencies filing themselves into the
  operator's own queue — they no longer do.
- **`CrawlTargetStatus.NOT_CONFIGURED` finally means something.** Activating a target's
  first recipe moves it to `READY`. Until now nothing ever cleared the default, so a target
  linked without a recipe looked identical to a working one until a crawl ran and
  `getActiveForTarget` threw mid-job. `RUNNING`/`ERROR`/`READY` stay the job processor's to
  own — they report what happened; this reports what exists.

## 3. Surfaces

| Route | Job |
|---|---|
| `/dashboard` | Front door — agency name + status, setup checklist, website status card, "what's next" |
| `/dashboard/agency` | Identity: name, phone, licence. One form for create + edit; website field on create only |
| `/dashboard/instagram` | Connect / reconnect / disconnect, health, expiry, scopes; handles `?result=` |
| `/dashboard/website` | Website channel: add/edit address, toggle crawl consent, review state |
| `/dashboard/agencies` (admin) | Two queues — agencies awaiting activation, and websites awaiting review. Each row carries both decisions; each decision has its own footer |

Sidebar: **آژانس شما** (dashboard, agency, instagram, website) / **مدیریت** (admin-only:
agencies review, tours, crawler, users, AI chat/tasks) / **حساب** (profile, notifications).

## 4. Backend build surface

- `src/libs/crypto/` — `TokenCipherService` + global `CryptoModule`.
- `src/agency/` —
  - `agency.entity.ts`: `owner`, `status`, `statusReason`/`statusChangedAt`/`statusChangedBy`.
  - `agency-channel.entity.ts`: `optIn`/`consentAt`/`crawlTarget`, `review` (JSON, Tier-0),
    `reviewStatus` (indexed enum) + `reviewedAt`/`reviewedBy`/`reviewNote`.
  - `agency.website-url.ts` — `normalizeWebsiteUrl` + `IsWebsiteUrl` validator.
  - `agency.service.ts` — self-service: `findByOwner`/`createForOwner`/`updateForOwner`/
    `recordInstagramChannel`/`setWebsiteChannel`/`clearWebsiteChannel`/`countChannelTours`;
    admin: `listForReview` (3 queries, not N+1; `created_at, id` order so ties don't
    reshuffle the queue; a `websiteReview` filter resolves channels first and narrows the
    agency query), `findInstagramAccount`, `changeStatus`, `reviewWebsiteChannel`.
    `resetWebsiteReview` is private and is the single place the "a review belongs to an
    address" invariant lives. `listChannels` populates `crawlTarget` and `reviewedBy`.
  - `agency.me.controller.ts` — `/agencies/me` (+ `/website`), agency-scoped.
  - `agency.controller.ts` — `/agencies` admin CRUD + channels + `GET ?status=` +
    `GET ?websiteReview=` + `PATCH :id/status` + `PATCH channels/:id/review`.
  - `dtos/agency-me.dto.ts` (whitelist projection incl. website), `dtos/agency-review.dto.ts`
    (admin projection incl. `notes`, decision history, website review state; `ReviewWebsiteDto`
    uses `@ValidateIf` for the approve/reject asymmetry).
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
- `website/website.types.ts` derives `none` / `awaiting-consent` / `in-review` / `approved`
  / `needs-coordination` / `linked` / `paused` from the server's
  `{crawlConsent, reviewStatus, linked}` facts (§2.7).
- `agencies/` review modal orders the way the question is actually answered: who are they
  → what did they give us → what did we decide last time → what now. Opens on the pending
  filter by default. The website decision and the activation decision are separate blocks
  with **separate footers** — sharing one bottom bar is how an operator who meant to accept
  a site activates a business instead. A website decision keeps the modal open (the next
  move is often the activation below it) and swaps in the row the server returned, so the
  form is never stale; the reset effect is keyed on `agency.id` so doing that cannot wipe a
  half-typed activation reason.
- `websiteReviewMeta` deliberately does not reuse `reviewStatusMeta`'s words: an agency and
  an address are both "در انتظار بررسی" at some point, and two identical chips on one row
  tell an operator nothing about which question is still open.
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
| **Admin notification when a website enters review** | §6's own rule: 3–5 agencies is a phone call. The queue is the inbox for now | With more agencies, alongside the token-refresh job |
| **Re-queuing a linked site whose review is withdrawn** | Rejecting an already-linked site is allowed and does not unlink it — the crawl keeps running. Rare, and unlinking is a deliberate operational act we don't want automated | If a rejection ever needs to stop ingest, decide it with §8's suspension question |
| **Expiring an approval** | A site redesign silently invalidates a Tier-0 pass; only a changed *address* re-queues. Wants a real failure signal, not a timer | With M5's repair loop |
| Showing the agency its Tier-0 result | A failure is "a lead, not a dead end" (standards doc) — wording is a sales decision. `needs-coordination` names a next step instead; the checklist itself stays internal | If an agency asks *which* check failed |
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

E4-10 is lint-clean (type-check included) and verified end to end against the dev server,
admin-authenticated, on a database carrying the E1 pilot data:

- Back-fill: the one existing website channel (linked, `tukansafir.com`) came up `approved`
  with `reviewedAt` recovered and `reviewedBy` null, as intended; no other channel moved.
- **The case that was structurally invisible before:** an agency whose status was already
  `active` changed its address → approval and Tier-0 evidence cleared → the row appeared
  under `?websiteReview=pending`. Same result through the admin `PATCH channels/:id`.
- Decision validation: approve without `tier0` 400s; reject without `note` 400s; a partial
  `tier0` 400s per missing check; `pending` is rejected as a decision; reviewing an
  Instagram channel 400s.
- Reject-with-note stores the note, the failing check, and the decider (falling back to the
  phone for a user with no name), and the row leaves `pending` for `rejected`.
- Decoupling: `PATCH :id/status` carrying a stale all-true `tier0` had it stripped and left
  the channel's `rejected` state and its `priceInText: false` untouched.
- Route order: `channels/:id/review` maps ahead of `channels/:id`; unauthenticated 401.

The second pass (§2.7) is lint-clean and verified the same way:

- `GET /agencies/me` carries `reviewStatus` and **nothing else** from the review — no
  Tier-0 blob, no note, no reviewer.
- The link gate, all four ways: unlink always allowed; linking a `pending` website 409s;
  linking a `rejected` one 409s; approving then linking succeeds. A single call carrying
  both a new address and a `crawlTargetId` is refused by the reset it triggers, and leaves
  the address untouched — no partial state.
- Target lifecycle: a freshly created target reads `not_configured`; activating its first
  recipe moves it to `ready`.

**Not verified:** the panel was exercised through the API rather than the browser — the
modal's two-footer layout, the filter divider, and the three new website-card states have
not been looked at on a screen. The `sky` tone on `approved` is the only colour in the
website card that isn't already in `websiteStateMeta`'s vocabulary.

**Found in passing, not fixed:** `DELETE /crawler/targets/:id` 500s when a recipe still
references the target (FK violation surfacing raw). It should be a 409 with a message, the
way the linked-website delete guard already is.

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
- ~~**Should the crawler wizard's test agencies land in the review queue?**~~ **Answered
  (§2.7):** no. Creating a website channel together with its crawl target records an
  acceptance, because that is what the operator just did.
- **Does `needs-coordination` actually get followed up?** The copy promises a call
  («همکاران ما تماس می‌گیرند») and nothing in the system schedules one — the rejection note
  is the only trace, and it is admin-only. Honest today at 3–5 agencies; it becomes a lie
  the first time nobody calls.
- **Is `reviewNote` ever agency-facing?** Internal today, and the agency reads
  `needs-coordination` instead. If that note ever becomes the message, operators need
  telling *before* they write the first one — they are currently writing for colleagues.
- **Should rejecting a linked site stop the crawl?** It does not: rejection leaves
  `crawlTarget` in place and ingestion continues. Deliberate (unlinking is an operational
  act), and the same shape as §8's unresolved suspension question — worth deciding both at
  once, before the first real rejection of a live site.
