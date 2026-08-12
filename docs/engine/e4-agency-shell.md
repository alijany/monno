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

§2.5's storage was right (Tier-0 on the channel) but its lifecycle wasn't: the only writer
was `PATCH /agencies/:id/status`, so an already-`active` agency had no door to review, an
address change silently kept the old approval, and nothing ever queued a review despite the
panel promising one («همکاران ما سایت را بررسی می‌کنند», inferred from `crawlConsent &&
!linked` — the absence of a crawl target, not an actual review).

**Fix: `reviewStatus` is a column on the channel** (`pending`/`approved`/`rejected`,
indexed) + `reviewedAt`/`reviewedBy`/`reviewNote`. `review` (Tier-0 JSON) stays evidence;
`reviewStatus` is what gets queried, per the §3 JSON-until-queried lean.

- **Trigger is data, not a job.** Both doors that can move a website address —
  `PUT /agencies/me/website` and admin `PATCH /agencies/channels/:id` — call one private
  `resetWebsiteReview`: address changed → decision + evidence cleared → back to `pending`.
  An approval never survives pointing at a different host. This is the queue's only
  trigger; the operator's inbox cannot drift from what agencies have done.
- **`PATCH /agencies/channels/:id/review` is its own door.** `tier0` left
  `ChangeAgencyStatusDto` — same split as `PUT /website` vs `PUT /agencies/me`. Old clients
  sending `tier0` on a status change have it silently stripped by `whitelist`.
- **Approve requires all-5 `tier0`; reject requires `note`; both optional the other way.**
  Approving asserts "I looked"; rejecting is often for a reason outside the five (parked
  domain, wrong business) where forced ticks would be theatre. A failing check never blocks
  anything — §2.5's rule is unchanged. A decision *replaces* `review`, never merges — a
  checklist-less rejection clears stale ticks rather than keeping them.
- **Two independent filters, one screen.** `?status=` (agency) and `?websiteReview=`
  (channel) — most `websiteReview=pending` rows belong to agencies `status` already calls
  done. One filter-chip row, divided, so an operator on «فعال» doesn't mistake it for
  website work.
- **Acceptance gates linking, server-side.** `PATCH /agencies/channels/:id` 409s a
  `crawlTargetId` on a non-`approved` website — checked *after* the address-reset block, so
  a request moving the address and linking in one call can't outrun the reset (verified: no
  partial state). Unlinking (`crawlTargetId: null`) is always allowed. `linkBlocker()`
  (`crawler.types.ts`, `not-reviewed`/`website-rejected`) mirrors this client-side so picker
  and server agree.
- **Wizard's آژانس آزمایشی mode self-accepts.** `addChannel` stamps `approved` when a
  website channel is created *with* its crawl target — the operator chose that site for an
  agency they just invented, so linking *is* the acceptance. Keeps test agencies out of the
  real review queue.
- **Agency sees `reviewStatus` only** — never the Tier-0 blob or `reviewNote`
  (`MyAgencyWebsite`). `websiteState()` derives `in-review`/`approved`/`needs-coordination`
  from `{crawlConsent, reviewStatus, linked}`; precedence is consent → linked → review
  (consent is the only fact the agency can act on; `linked` describes what's actually
  happening to their data, which outranks the review — a rejected-but-still-crawling site is
  our internal inconsistency, not something the agency's card should surface). `approved`
  promises nothing about timing — recipe authoring is still manual (§9.2);
  `needs-coordination` names a next step, never the checklist.
- **`CrawlTargetStatus.NOT_CONFIGURED` → `READY` on first recipe activation**
  (`recipe.service.ts#activate`, adjacent fix). Previously nothing ever cleared the
  default, so a recipeless linked target looked identical to a working one until a crawl
  threw mid-job. `RUNNING`/`ERROR`/`READY` afterward stay the job processor's.
- **Back-fill:** a channel counts as already-accepted if it has a `review` blob *or* a
  linked `crawlTarget` (linking predates the checklist for E1 rows). `reviewedBy` stays
  null on those — unknown decider, stated rather than invented.
- **Migrations must be generated, not hand-written.** `migrations/.snapshot-app.json` is
  committed and is what `createMigration()` diffs against; a hand-written migration leaves
  it stale and the next boot generates a duplicate that collides. Workflow: change entities
  → boot → commit the generated migration + snapshot, hand-add data statements to that file.

### 2.7 The agency's own tours (E4-4)

Until this landed the agency could see **a number** — «۱۲ تور» on the website card — and
nothing else: `/tours` is admin-only, so neither what we had read from their site nor a way
to add a tour that isn't on it existed for them. E1 already had the store, the sink, manual
entry (E1-6), the capacity flip and an admin UI; the gap was one agency-scoped door and one
screen. Same shape as `/agencies/me`: a separate controller (`tours/me`, registered ahead
of `/tours/:id`) that resolves the caller's agency from the session and **cannot** name
another one.

- **One list, not two.** Crawled and hand-entered tours sit together, source as a chip on
  the row. To an agency a tour is a tour; splitting the screen by provenance would only
  make them ask which half to look in. Ordered `created_at DESC` rather than the admin
  list's `updated_at`, which reshuffles on every crawl and moves rows under the reader's
  finger.
#### Two owners, not two kinds of tour (corrected 2026-08-10)

The first cut of this section said "crawled rows are read-only, capacity is the exception".
That framing was wrong, and wrong in a way that cost work: it made capacity look like a
carve-out to be minimised, which is why the per-option flip was deferred and why the agency
form refused hotel options. The rule is simpler than the exception was:

| Owner of… | Crawled tour | Hand-entered tour |
|---|---|---|
| **Content** — fields, the set of hotel options, photos | the sink | the agency |
| **Capacity** — the tour's, and each option's | **the agency** | the agency |

**The tour's channel decides who owns its content. Nothing else.** Capacity is never the
sink's, at either level. Two consequences that are now structural rather than incidental:

- Content writes go through **`getOwnEditableOrThrow`** (404 if not theirs, 409 if the
  crawl owns it) — `PATCH /tours/me/:id` and both photo endpoints. Capacity writes go
  through plain `getOwnOrThrow`, on both kinds: `POST /tours/me/:id/capacity` and
  `POST /tours/me/:id/variants/:variantId/capacity`.
- The projection carries **`canEditContent`** (was `editable`) and deliberately has **no**
  companion flag for capacity — a second flag would only invite a caller to check the wrong
  one. If it is your tour, its capacity is yours.

- **The bug that made the flip a lie, at both levels.** `tour.sink.ts` overwrote
  `capacityStatus` on every crawl — for the tour (found 2026-08-09) and for each variant
  (2026-08-10) — and `mahbantour.recipe.json` genuinely extracts it, so «پر شد» would have
  been silently reverted on the next run. **Fix: once `capacityConfirmedAt` is set,
  extraction stops writing that capacity, permanently.** Not "for one crawl" — an expiring
  guard is a revert with a delay. `TourVariantEntity` gained the same column
  (`Migration20260810041721`) so the rule reads identically at both levels, which also
  closes the same hole under the *admin's* per-option flip. It states in one sentence what
  the agency can rely on: *if you set the capacity, the automatic reading no longer changes
  it.* Everything else on the row keeps following the site — verified at both levels.
- **Editing hotel options merges, it does not rebuild.** `syncVariants` matches on
  `variantKey` — the normalized `(hotelName, roomBasis)` pair that is already unique per
  tour and already how the sink's `upsertVariants` merges. The obvious delete-and-recreate
  implementation silently cost three things: the row ids (so the per-option capacity route
  would 404 after any edit), each option's `capacityStatus`, and its `capacityConfirmedAt`
  — an agency fixing a price would have wiped every «پر شد» they had set. This was a live
  defect in the **admin** variant editor too, which sends only four fields back. Capacity is
  never touched on an existing row: it is not content.
- **A hand-entered option inherits the tour's stated capacity** rather than defaulting to
  «نامشخص». Someone has just described this tour and said whether it is available; its
  options are part of that description, so an option claiming unknown beside an available
  tour would be a gap nobody created. Stating it is a confirmation, so it is stamped as one.
  (This is not the same as inferring a *missing* value — Invariant 4 governs extraction.)
- **Public visibility is reported per row, and both forms of that rule live in one file.**
  `tour.visibility.ts` holds the public-listing rule as the query the public listing runs
  *and* as `tourListingBlocker(tour)` for this projection — the same arrangement as
  `linkBlocker()` in §2.6, and for the same reason: a panel promising a listing the public
  query doesn't produce is a bug found days later. The agency's own status is deliberately
  **not** folded into the per-tour blocker; it is one fact about the account, stated once
  in a banner, so a pending agency's cards still show their own reasons underneath.
- **`MyTour` is its own whitelist, not a relaxed `TourEntity`.** No `raw`, `fingerprint`,
  `externalId`, no `destinationResolution*` — the agency should not have to debug our
  matching machinery — and no agency fields, since the reader is the agency. What they may
  *set* is a whitelist too (`MyTourFieldsDto`), so `agencyId` from a request body is
  stripped rather than trusted.
- **A missing value renders «نامشخص» here too**, and that is a feature on this screen: a
  blank price is how an agency discovers our reading of their site has a gap. Expect the
  first support calls to be about exactly that.
- **Photos are their own endpoints, not a field on the form** (added 2026-08-09).
  `POST /tours/me/:id/images` (multipart) and `DELETE /tours/me/:id/images?url=`. The
  planner fuses upload and save into one act because Meta *fetches* the image from a URL
  that must already exist; nothing couples a photo to a tour's other fields here, and
  adding or dropping one later is its own act — so the form stays JSON. Consequence the
  panel owns: creating a tour holds picked files until the row exists, then uploads them,
  and a failed upload reports which photo didn't make it rather than failing a save that
  already succeeded.
- **Only hand-entered tours take photos.** Every one of the three live recipes extracts
  `images`, so an upload onto a crawled row would survive exactly until the next crawl —
  the same reasoning as the read-only rule, with no new exception. The editable check runs
  *before* the upload (`getOwnEditableOrThrow`), so a refusal never leaves an orphaned
  object in storage.
- **A delete can only reach the caller's own folder.** Objects are keyed
  `tours/agency-{id}/{uuid}.{ext}` and `TourAssetService` derives the storage key from that
  layout, refusing anything outside `agency-{callerId}/` — a crafted URL drops the
  reference but never touches the object. Storage is reached only when the row actually
  referenced that URL, so a repeated delete cannot remove an object a later upload reused.
- **`TourAssetService` is deliberately not `PublishAssetService`.** They look alike today,
  but one exists to satisfy Meta (JPEG/PNG only, because Meta fetches it) and the other
  serves our own listing (WebP is fine, the size budget is page weight). Merging them would
  couple two sets of rules that answer to different owners.
- **Hotel options are edited in the same form, and priced by the same rule as a crawl.**
  Optional and usually empty — most agencies sell one tour at one price, and a table they
  had to empty first would make the common case the awkward one. Once a row carries a
  price, `applyTourPricing` turns the tour's price into the min→max range over the options
  and the tour-level price/hotel inputs are **disabled rather than hidden**, so the agency
  sees why they stopped being editable. The form never sends a price it no longer owns.

## 3. Surfaces

| Route | Job |
|---|---|
| `/dashboard` | Front door — agency name + status, setup checklist, website status card, "what's next" |
| `/dashboard/agency` | Identity: name, phone, licence. One form for create + edit; website field on create only |
| `/dashboard/instagram` | Connect / reconnect / disconnect, health, expiry, scopes; handles `?result=` |
| `/dashboard/website` | Website channel: add/edit address, toggle crawl consent, review state |
| `/dashboard/my-tours` | «تورهای من» — crawled + hand-entered tours, capacity flip, add/edit (E4-4) |
| `/dashboard/agencies` (admin) | Two queues — agencies awaiting activation, and websites awaiting review. Each row carries both decisions; each decision has its own footer |

Sidebar: **آژانس شما** (dashboard, agency, instagram, my-tours, planner, website) / **مدیریت** (admin-only:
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
- `src/tour/` (E4-4) —
  - `tour.me.controller.ts` — `/tours/me` (list, create, `PATCH :id`, `POST :id/capacity`,
    `POST :id/variants/:variantId/capacity`, `POST :id/images`, `DELETE :id/images`),
    agency-scoped; registered ahead of `TourController` in `tour.module.ts`.
  - `tour.service.ts` — the two gates are the model in code: `getOwnOrThrow` for capacity
    (both kinds), `getOwnEditableOrThrow` for content (409 on crawled). Then
    `listForAgency` / `createOwnManual` / `updateOwnManual` / `setOwnCapacity` /
    `setOwnVariantCapacity` / `addImage` / `removeImage`, each delegating to the existing
    write path so manual entry and admin entry can't diverge. `syncVariants` is the
    merge-by-`variantKey` that replaced the old destroy-and-rebuild.
  - `tour-variant.entity.ts` — `capacityConfirmedAt`, mirroring the tour's.
  - `tour.asset.service.ts` — validate, store under `tours/agency-{id}/`, and a delete that
    provably stays inside the caller's folder. `TOUR_IMAGE_*` constants in `tour.constants.ts`.
  - `tour.visibility.ts` — the public-listing rule in both its forms; `tour.public.service.ts`
    now reads its query from here.
  - `dtos/my-tour.dto.ts` — `MyTour` projection + `MyTourFieldsDto` (what an agency may set).
  - `tour.sink.ts` — capacity guard: extraction stops writing `capacityStatus` once
    `capacityConfirmedAt` is set.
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

Domains under `src/app/dashboard/`: `agency/`, `instagram/`, `website/`, `my-tours/`,
`agencies/` (admin) — standard conventions (`*.types.ts`, `*.api.ts` with SWR helpers,
`*.component.*.tsx`, `DataView`), plus `dashboard.component.setup-checklist.tsx` in the
shared shell.

- `/agencies/me` and `/instagram/account` return **envelopes**
  (`{agency: … | null}`, `{connected, account}`), so "not set up yet" is an ordinary
  rendered state, not a `DataView` empty branch.
- Codes on the server, Persian wording in the panel — the split used by the Instagram
  `?result=` callback, the website's `websiteState()`, and the Tier-0 checklist labels.
- `website/website.types.ts` derives `none` / `awaiting-consent` / `in-review` / `approved`
  / `needs-coordination` / `linked` / `paused` from the server's
  `{crawlConsent, reviewStatus, linked}` facts (§2.6).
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
- `my-tours/` (E4-4) — cards, not the admin table: the reader is phone-first and RTL, and
  both things they came to do (read the row, tap «پر شد») must fit without a horizontal
  scroll. Rendering reuses `libs/format/format.tour.ts`, already shared with the public
  listing, so «نامشخص» and the price-range wording cannot drift between the two places an
  agency's tour is shown. Empty state offers both doors — add a tour, or introduce the
  website — because which one is right is the agency's answer, not ours. The website card's
  tour count links here; a bare number with nowhere to go was the whole gap.
  `my-tours.component.images.tsx` holds the photo strip and `TourThumb`, which is
  deliberately **not** the public listing's `TourImage`: that component's designed gradient
  placeholder exists so a public page never looks half-built, and here the opposite is
  wanted — a tour with no photo must look like a tour with no photo, or the agency can't
  see which ones are still bare. Uploads are one-shot calls (`uploadTourImage`,
  `deleteTourImage`) rather than SWR mutation hooks, the same shape as `findCityByName`:
  they run from event handlers, sometimes in a loop, and a hook can't be given an id that
  didn't exist when the component rendered.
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
| ~~E4-4 my-tours~~ | ✅ **done 2026-08-09** (§2.7) | — |
| E4-5 leads report | Separate backlog item; no leads exist until E2-M4 | With the lead seam |
| ~~Hotel options (variants) in the agency form~~ | ✅ **done 2026-08-10** (§2.7) | — |
| ~~Per-variant capacity flip for the agency~~ | ✅ **done 2026-08-10** (§2.7) — column, guard, endpoint and UI; fixed the admin flip's revert bug with it | — |
| **Mirroring crawled photos into our storage** | Own task brief: `docs/tasks/tour-image-mirroring.md`. Blocks the planner's compose-from-tour | Next, and before the tour picker |
| **Deleting a hand-entered tour** | `ScheduledPost.tour` FKs to it, so deletion needs a rule (refuse? unlink?) rather than a button | When an agency has actually mis-entered one |
| **Editing crawled rows (a per-field override layer)** | Needs per-field provenance so a crawl knows what not to touch. §2.7's read-only rule is honest without it | First agency whose site we read wrongly and can't fix by recipe |
| ~~Images on a hand-entered tour~~ | ✅ **done 2026-08-09** (§2.7) | — |
| **Reordering photos / picking the cover** | The first upload is the cover; changing it is remove-and-re-add. Drag-to-reorder is a real interaction, not a flag | If an agency uploads enough photos to care about their order |
| **Resizing / transcoding uploads (`sharp`)** | Same call as the planner made: no native dependency until something is actually refused. A 5MB cap keeps the page honest meanwhile | If agencies upload photos that make the listing slow |
| **Photos on a crawled tour** | Every live recipe extracts `images`, so an upload would be reverted on the next crawl — it needs the per-field override layer above, not a special case | With the override layer |
| **Variant-level currency, price basis and flight type in the agency form** | Inherited from the tour; four fields per row is the ceiling for a form used on a phone | If an agency prices one hotel option in a different currency |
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

**E4-10** is lint-clean (type-check included) and verified end to end against the dev
server, admin-authenticated, on a database carrying the E1 pilot data:

- Back-fill: the linked `tukansafir.com` channel came up `approved` with `reviewedAt`
  recovered and `reviewedBy` null; no other channel moved.
- **The case that was structurally invisible before:** an already-`active` agency changed
  its address → approval + evidence cleared → row appeared under `?websiteReview=pending`
  (via both the agency's own `PUT` and the admin `PATCH`).
- Decision validation: approve w/o `tier0` 400s; reject w/o `note` 400s; a partial `tier0`
  400s; `pending` rejected as a decision; reviewing an Instagram channel 400s.
- Reject-with-note stores note + failing check + decider (phone fallback); row moves
  `pending` → `rejected`.
- Decoupling: `PATCH :id/status` carrying a stale all-true `tier0` had it stripped, leaving
  the channel's `rejected` state untouched.
- Route order: `channels/:id/review` maps ahead of `channels/:id`; unauthenticated 401.
- Link gate: unlink always allowed; linking `pending`/`rejected` 409s; approve-then-link
  succeeds; a combined address+link request is refused with no partial state.
- `GET /agencies/me` carries `reviewStatus` only — no Tier-0/note/reviewer.
- Target lifecycle: fresh target `not_configured` → `ready` on first recipe activation.

**Not verified:** browser UI — the modal's two-footer layout, the filter divider, and the
three new website-card states have not been looked at on a screen. The `sky` tone on
`approved` is the only colour in the website card outside `websiteStateMeta`'s existing
vocabulary.

**E4-4** is lint-clean (type-check included) and verified against the dev database with a
throwaway harness that created its own agencies, website channel and crawl target, drove
`TourSink.consume` directly, and deleted everything it made (27 checks, all passing):

- Crawl → the tour appears in the agency's list as `source: website`, `editable: false`;
  the projection carries no `raw`/`fingerprint`/`externalId`/agency fields.
- **The guard, on the case that was broken:** flip to `filled` → re-crawl with the site
  still saying `available` and a changed price → capacity stayed `filled`, price updated.
  A tour nobody confirmed still follows the site (`available` → `filled`), so the guard is
  the confirmation and not a general freeze.
- Editing a crawled tour 409s; manual create/edit works and stamps `capacityConfirmedAt`.
- Isolation: another agency's tour id reads 404 on both read and capacity flip, and never
  appears in their list. Unauthenticated: 401 on every `/tours/me` verb; `/tours/me` matches
  ahead of `/tours/:id`.
- Filters (`capacityStatus`, `channel`) and `limit` narrow without losing `total`.
- Visibility, both forms agreeing: a departed tour reports `departed` and is absent from
  `GET /public/tours`; a future one is present; a pending agency's tour is in neither.

**Tour photos** (2026-08-09) were verified the same way, against **real object storage**
(18 checks, all passing): a stored object lands under `tours/agency-{id}/`, is readable
back byte-for-byte, and attaches to the tour with the first upload staying the cover; PDF,
oversized and empty uploads are refused; a crawled row 409s and another agency's row 404s
*before* anything is stored; removing detaches, promotes the next photo to cover, and is a
no-op on a repeat; a discarded object is really gone; and a URL rewritten to point at
another agency's folder drops the reference **without** deleting that agency's object.
`POST`/`DELETE /tours/me/:id/images` 401 unauthenticated.

**The ownership model** (2026-08-10) was verified the same way (20 checks, all passing):
a crawled tour's content stays refused while a per-option flip on it succeeds and stamps a
confirmation; re-crawling leaves the confirmed option's capacity alone but still updates its
price, and an unconfirmed option still follows the site; a hand-entered tour's options
produce the min→max range and inherit its stated capacity; editing that option set keeps the
unchanged row's **id and capacity confirmation** while dropping and adding the others,
re-derives the range, and clears cleanly on `[]`; another agency cannot flip an option, and
a variant id belonging to a different tour is refused. `Migration20260810041721` was
generated by booting the app (§2.6's rule) — one column, snapshot in step.

**Found while verifying — a deployment question, not a code one:** the URL we store comes
from `S3_DOMAIN`, which is `http://localhost/minio` in the dev env and is *not* reachable
from inside the container (the harness had to assert against `S3_ENDPOINT` directly). Tour
photos are loaded by the **visitor's browser**, so `S3_DOMAIN` must be a genuinely public
base in production or every uploaded photo renders as `TourThumb`'s empty state. Same
family as M5's open "can Meta's fetcher reach our RustFS" question, and owned by the same
people.

**Not verified:** the browser UI — the card layout, the filter chips, the form modal, the
photo strip and the empty states have not been looked at on a screen. Panel login is SMS-OTP
and reading a live code out of Redis is (correctly) not something this environment allows,
so the HTTP layer was exercised unauthenticated only and every authenticated path was driven
through the services instead.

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
  (§2.6):** no — creating a channel with its crawl target records an acceptance.
- **Does `needs-coordination` actually get followed up?** The copy promises a call
  («همکاران ما تماس می‌گیرند») and nothing in the system schedules one — the rejection note
  is the only trace, and it is admin-only. Honest today at 3–5 agencies; it becomes a lie
  the first time nobody calls.
- **Is `reviewNote` ever agency-facing?** Internal today, and the agency reads
  `needs-coordination` instead. If that note ever becomes the message, operators need
  telling *before* they write the first one — they are currently writing for colleagues.
- **What does an agency do about a wrongly-extracted price?** Today: tell us, and we fix
  the recipe. §2.7 makes the wrong value *visible*, which is the improvement; it does not
  give them a fix. Correct at 3–5 agencies where that is a phone call — the first agency
  who can't reach us for a day is when the override layer (§6) stops being deferrable.
- **Does the capacity guard ever need releasing?** Once an agency confirms capacity on a
  crawled tour, the site never drives that field again. Deliberate and explainable, but
  there is no "let the site take it back" action. Add one only if an agency asks; a reset
  nobody requested would silently undo the thing they were promised.
- **Should rejecting a linked site stop the crawl?** It does not: rejection leaves
  `crawlTarget` in place and ingestion continues. Deliberate (unlinking is an operational
  act), and the same shape as §8's unresolved suspension question — worth deciding both at
  once, before the first real rejection of a live site.
