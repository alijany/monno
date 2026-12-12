# E4 Agency Shell — Architecture & Decisions of Record

Scope: **E4-1** (signup/login, profile, Instagram connect), **E4-4** (own tours),
**E4-8** (website channel), **E4-9/10** (admin activation and website review),
**E4-11** (shell UX), **E4-12/13** (launch availability and feature demand), team membership,
and real-agency crawl provisioning. Companion to
`docs/product/mvp.md` §3 (E4 backlog). Living status: `docs/e2-state.md`.

The shell is the agency's working surface for tours, requests and follow-up. The
2026-10-30 launch contract below supersedes Instagram-required setup/readiness in older
sections. Existing connection/planner implementation remains a later gated capability.
This doc distinguishes built agency/onboarding behavior from the approved launch changes.

**Covers product requirements and implementation only.** Deployment, hosting, provider
migrations and release operations are out of scope — if a task turns out to need one, note
it and keep building the product around it.

## 1. Who this is for

**The agency owner** — Persian, RTL, phone-first, non-technical. They are not looking for a
dashboard; the current launch gives them tour visibility and enquiries they can follow
up. The shell identifies the acting agency, shows source/tour readiness and leads into
manual request handling. Instagram connection is not a required setup step while that
capability is unavailable. Older enabled-Instagram behavior is retained behind that gate.

**The internal operator**, for the admin-only review surface (§2.5): who is waiting to be
activated, and on what evidence.

## 2. Decisions of record

### 2.1 Agency ownership & activation

- **Membership, not an owner column.** Who may act for an agency is a `RolesEntity` row
  scoped to that agency (`roles_entity.agency_id`), one of which carries `AGENCY_OWNER` —
  see §2.8. `AgencyEntity.owner` is gone: a second answer to "who owns this agency" would
  need an invariant defended on signup and on every ownership transfer. Agencies with no
  members at all remain normal — E1 created them admin-side, before self-signup existed.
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
- Instagram connection and licence are review evidence, not activation gates. The operator
  decides whether that evidence is sufficient; neither field is required by the API.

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
  coming back with a token we can't store would burn the grant. Rotating the key makes
  stored credentials unreadable and therefore requires every agency to reconnect; this is
  a deployment migration, not token expiry.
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

Authentication is one passwordless OTP mechanism for both first-time and returning
agencies, but it no longer presents both states as “sign in with your registered number.”
Setup is `/for-agencies/register` (2026-12-04): the agency profile first, then sign-in or
account creation as the last step when the visitor is signed out; a signed-in visitor just
submits. Returning agencies use `/login?intent=login`. The navbar's "Sign in" is for every
audience; all landing rules are in `e7-public-site.md` §Sign-in and landing. OTP
verification remains the source of truth: an unknown phone or email creates a user. An
account reaches the panel's agency routes only with an accepted membership, so the agency
menu is never shown to an account that is not an agency.

Home screen is an activation checklist (Stripe/Shopify pattern). Exactly one step is
*current* (the first unfinished one). **Every step must be completable** — work not built
yet never appears as an unfinishable step. This is why the website channel (§2.4) is not a
step in it: it's optional and stays optional, so a step for it could never be ticked by an
agency without a site.

**The checklist owns the only primary button until an agency exists, and not after
(2026-08-28).** Setup is the whole job of the first visit, so mid-signup its current step
is the page's dominant action. Once the agency row exists the front door's subject changes
from "finish setting up" to "are my tours visible", and the tour overview takes that
position — `SetupChecklist` is passed `secondaryActions` and its current step keeps the
highlight without the filled button. Two filled green buttons on one screen is precisely
the "where do I click" question the single-primary rule exists to answer.

**A completed checklist collapses (E4-11).** Adding the agency profile completes setup.
The checklist folds to one line with a `View steps` toggle and the tour overview leads.
Instagram is optional only after product activation; its health cannot block readiness
or the tour overview. See §2026-10 launch availability for navigation and direct links.

### 2.4 Website channel (E4-8)

A website channel carries three separate facts: (1) its address; (2) whether the agency
currently permits reading it (`optIn`/`consentAt`); and (3) whether we configured a crawler
after review. During signup, supplying the optional address after the in-place terms
disclosure grants (2). After signup, address and consent remain separate controls, and
withdrawing consent is always available. Each agency has one website channel and represents
one brand in the current product.

- **The address is asked at signup; consent is disclosed, not asked (revised E4-11).** The
  agency-creation form carries an optional site URL and no toggle. Supplying an address
  grants reading it: `createForOwner` writes `optIn: true` with a stamped `consentAt`.

  The switch that used to sit there defaulted to *on* while the explanation of what reading
  means — public pages only, no login, stoppable any time — lived on a website surface a
  signing-up agency had never seen. That is a decision dressed as a choice, and the fix is
  either to make it a real informed question or to stop pretending it is one. **We chose the
  second**: reading is the entire reason the field is offered, and an address supplied with
  reading switched off would sit inert until the agency found a toggle nothing had sent them
  to. The disclosure moved to where disclosures belong — terms §5 (`/terms`, both locales) —
  and the signup note states it in place, with the link.

  What this costs, stated plainly: `consentAt` now records *when they accepted the terms*,
  not a deliberate per-site act. Two things keep that honest — withdrawal is a real switch
  on `/dashboard/agency/website` that stops ingest outright (`tour.sink.ts` gates on
  `optIn`), and a Tier-0 review still stands between consent and any crawl actually running
  (§2.6). Revisit if an agency is ever surprised to find its site had been read.
- **Managed on its own surface after.** The address moves to `/dashboard/agency/website`
  with its own endpoints (`PUT`/`DELETE /agencies/me/website`), so a later "fix my phone
  number" save can never re-affirm or withdraw consent as a side effect. `whitelist: true`
  on `PUT /agencies/me` strips website fields — enforced, not conventional.
- **The price basis default shares the surface, not the channel.** It is an
  `AgencyEntity` column, because a channel row can be replaced when its address changes,
  so the section shows with or without a website. The owner writes it through
  `PUT /agencies/me/website/settings` (`CHANNEL_MANAGE`); members read. Instant checkout,
  also an `AgencyEntity` column, moved to the bookings page (2026-12-11): it decides how
  bookings arrive, so it sits above the list it shapes, and the website section points
  there. The owner writes it through `PUT /agencies/me/booking-settings`
  (`PARTNER_OFFER_WRITE`). Staff write either through `PATCH /agencies/:id`. Behavior:
  `tour-variants-and-pricing.md` §10 and `partner-sales.md` §Bookings.
- **"We have no website" is an answer the system stores (E4-11).**
  `AgencyEntity.websiteDeclinedAt`, set through `PUT /agencies/me/website/declined`. Without
  it the home card asked for a site on every visit with no way to ever answer — a permanent
  primary button an agency without a site could never satisfy, which is the same broken
  promise §2.3 refuses to put in the checklist, just moved outside it. A timestamp rather
  than a boolean, for the reason `consentAt` is one: absence means *unasked*, not *said no*.
  `setWebsiteChannel` clears it (naming a site is how they change their mind) and the
  endpoint 409s while a channel exists, so the two can't contradict each other. The card now
  has three positions — offer, recorded "no" (a muted line with an undo), site state — and
  its button is never primary: the checklist owns the only primary on that screen.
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
- **Staff can create an agency, with its manager (2026-12-04).** `POST /agencies` (admin)
  takes the identity fields, an optional website with an explicit `crawlConsent` (staff
  typing an address is not the agency's consent, §2.4 — it defaults to off), an internal
  `notes`, and an `owner`: an existing account by `userId`, or a person by phone or email,
  found if they have an account and otherwise created unclaimed, exactly as an invitation
  would. The owner gets an accepted `agency_owner` row in the same flush as the agency and
  is notified with the invitation event. The agency starts `pending`; activation stays its
  own decision on the detail page. `owner` is optional on the API only because the
  crawler's test-target wizard creates member-less agencies; the dashboard form always
  sends one.
- **Staff can correct the manager's name, phone or email** with `PATCH /agencies/:id/owner`.
  The owner is resolved from the membership row, never from the request. This edits the
  person's *account*, their sign-in identity everywhere, so a phone or email another account
  holds is refused (`account.phone_taken` / `account.email_taken`), clearing both is refused,
  and a changed email loses `emailVerifiedAt`. Sessions survive because JWTs resolve users
  by id. Account resolution and the contact edit live in
  `apps/core-api/src/managed-account/`, which is shared with partners and marked as an
  extraction candidate for the boilerplate.
  A manager who holds the platform `admin` role is refused (`account.staff_not_editable`,
  2026-12-05): staff who onboard an agency under their own account would otherwise rename
  their staff sign-in to the agency's address and hand that sign-in, admin role included,
  to the agency. The detail response carries `ownerIsStaff`, and the panel offers only the
  manager change below for such an agency.
- **Staff can change who the manager is (2026-12-05).** `POST /agencies/:id/ownership`
  (admin) takes the same account shape as creation (`userId`, or phone/email with names)
  plus `keepPreviousOwner`. It changes the *membership*, never an account: the named
  person's existing row (member or open invitation) becomes an accepted `agency_owner`,
  otherwise an accepted row is created, and the previous owner is removed unless
  `keepPreviousOwner` demotes them to `agency_member`. Removal is the default because the
  main use is handing over an agency staff onboarded themselves, and a demoted staff
  account would keep lead and booking access. Unlike the agency-side transfer the new
  owner need not already be a member, and the route also gives a member-less agency its
  first owner. The member limit is checked against the result; naming the current owner is
  refused (`agency.member.already_owner`). One flush, then the new owner gets the
  ownership-transferred notification (SMS/email escalated). The previous owner is not
  notified: no event exists for removal. Data stays with the agency; only user-attributed
  records keep pointing at the previous owner, as history (`openedBy`, `publishedBy`,
  `decidedBy`, lead activity). Leads still assigned to a removed owner fall under the lead
  list's existing "unavailable" responsibility filter, and agency notifications follow the
  membership rows, so they reach the new owner without further changes.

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
  promises nothing about timing — recipe authoring is still manual (§2.9).
  `needs-coordination` is the agency-facing form of a rejected review: «نیاز به پیگیری»,
  not a promise that the team will initiate contact. The card keeps address editing visible
  and offers manual tour entry plus the configured support email. Editing the address resets
  the review to `pending`; after resolving a problem on the same address, an operator can
  review and approve it again. `reviewNote` remains internal — exposing it would change how
  operators must write it and is not part of the current product.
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
  make them ask which half to look in. The operational default is active tours ordered by
  nearest departure (unknown dates last, stable id tie-breaker); search covers title,
  destination, origin and hotel. Capacity/attention/closed views answer daily inventory
  questions, while provenance remains a secondary filter rather than the primary IA.
- **Read-only detail and reference facts (2026-11-11).** `GET /tours/me/:id` returns
  `{ tour: MyTour }` through `getOwnOrThrow`. It requires agency read, not `TOUR_WRITE`,
  because lead staff read tours. List and detail share one projection. That projection
  carries stated `services` (absent when none were stated, which is not "none included"),
  and each option's own `flightType` and `priceBasis` beside its currency and sold-out flag.
  Options never inherit tour-level flight, price or basis. The source-observation time is
  `freshness.lastObservedAt` on reread tours. Manual tours have none.
- **A tour we stopped finding is reported, not hidden.** Crawled rows carry a bounded
  `sourcePresence` — `seen`, `missing_once`, `removed` — and nothing else about the crawl:
  the agency's question is "is my site still showing this?", not "what did the crawler
  do?", so job ids, source-status machinery and failure evidence stay out of the DTO.
  A `missing_once` tour remains in the active operational set and stays publicly listed
  while we confirm; only `removed` moves it to the closed view with the existing
  `source-removed` listing blocker. Manual rows omit the field — they have no source to go
  missing from. The lifecycle behind those three words is
  `e1-extraction-engine.md` §4.

#### Two owners, not two kinds of tour (corrected 2026-08-10)

The first cut of this section said "crawled rows are read-only, capacity is the exception".
That framing was wrong, and wrong in a way that cost work: it made capacity look like a
carve-out to be minimised, which is why the per-option flip was deferred and why the agency
form refused hotel options. The rule is simpler than the exception was:

| Owner of… | Crawled tour | Hand-entered tour |
|---|---|---|
| **Content** — fields, the set of hotel options, photos | the sink | the agency |
| **Capacity** — each date's, and each option's sold-out flag | **the agency** | the agency |

**The tour's channel decides who owns its content. Nothing else.** Capacity is never the
sink's, at either level. Two consequences that are now structural rather than incidental:

- Content writes go through **`getOwnEditableOrThrow`** (404 if not theirs, 409 if the
  crawl owns it) — `PATCH /tours/me/:id` and both photo endpoints. Capacity writes go
  through plain `getOwnOrThrow`, on both kinds: `PUT /tours/me/:id/availability`
  (`{departureIds, soldOut}`), `PUT /tours/me/:id/seats` (`{departureId, capacity}`) and
  `PUT /tours/me/:id/variants/:variantId/availability` (`{soldOut}`). What they store, and how
  a tour's own answer follows from it, is `tour-variants-and-pricing.md` §11.
- The projection carries **`canEditContent`** (was `editable`) and deliberately has **no**
  companion flag for capacity — a second flag would only invite a caller to check the wrong
  one. If it is your tour, its capacity is yours.
- **Crawled content is never edited in Monno.** The card explains that the next crawl
  would replace any local content change and, when `sourceUrl` exists, links directly to
  «اصلاح در وب‌سایت». The agency changes fields, hotel options and photos on its own site;
  Monno reads the result on a later crawl. Capacity remains editable here because it is
  agency-owned and protected from subsequent crawls. The current correction path is
  deliberate: the agency reports a wrong extraction and the team fixes the recipe. A future
  task may surface a defined **extraction discrepancy**; generic change notifications and a
  per-field override layer are not the chosen model.

- **A flag the agency set is never reverted.** The sink once overwrote capacity on every
  crawl, so «پر شد» would have been undone by the next run (found 2026-08-09). Once
  `soldOutConfirmedAt` is set on a date or an option, extraction stops writing that flag,
  permanently. Not "for one crawl" — an expiring guard is a revert with a delay. The rule the
  agency can rely on: *if you set the capacity, the automatic reading no longer changes it.*
  Everything else on the row keeps following the site.
- **Editing hotel options merges, it does not rebuild.** `syncVariants` matches on
  `variantKey` — the normalized `(hotelName, roomBasis)` pair that is already unique per
  tour and already how the sink's `upsertVariants` merges. The obvious delete-and-recreate
  implementation silently cost three things: the row ids (so the per-option capacity route
  would 404 after any edit), each option's sold-out flag, and its confirmation time
  — an agency fixing a price would have wiped every «پر شد» they had set. This was a live
  defect in the **admin** variant editor too, which sends only four fields back. Capacity is
  never touched on an existing row: it is not content. Since options can select a shared
  catalog hotel, an option offering the same hotel and room basis is matched first, so it
  keeps its id, saved text and capacity after an admin links its hotel to a differently
  spelled one ([tour-variants-and-pricing.md §8](tour-variants-and-pricing.md#8-shared-hotel-catalog)).
- **Hotels come from the shared catalog ([§8](tour-variants-and-pricing.md#8-shared-hotel-catalog)).** Each option's hotel is picked from
  `GET /hotels/me`, which lists the tour's destination first but searches every city, for
  multi-stop tours; each result names its city, which is how same-name hotels are told apart.
  A missing hotel is proposed inline (name and city) and selected at once, so the tour is
  saved in the same sitting. The proposal is visible and selectable to the proposing agency
  only until a platform admin approves or links it; another agency's proposal is not found on
  search, read and write alike. An option saved before the catalog keeps its text and shows
  that it is not linked until the agency picks the hotel. Duplicating a tour copies its hotel
  links through the same checks.
- **A hand-entered date or option starts on sale.** The form asks nothing about capacity;
  the agency states it on the tour's page.
- **Manual capacity and website-derived capacity stay distinct.** Once an agency confirms
  capacity, the crawler no longer owns that value. There is no action to hand it back to the
  site; add one only if the product later introduces an explicit ownership transition.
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
- **A tour may link to its own page on the agency website.** Crawled tours already carry
  that page as `sourceUrl`; the manual create/edit form accepts the same optional URL and
  may clear it. This is tour content, distinct from the agency's general website channel.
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
- **Crawled photos are mirrored, not hotlinked** (2026-08-12). `TourSink` hands every
  extracted source URL to `TourImageMirrorService`, which writes the resulting public
  URLs back into the existing ordered `images` gallery and keeps `{source, stored, hash}`
  provenance in `imageSources`. An exact source match costs zero network; a renamed URL
  with the same SHA-256 reuses the tour's existing object. New bytes share
  `TourAssetService.storeBytes()` with manual uploads, including MIME/5MB validation and
  the `tours/agency-{id}/` ownership boundary. Obsolete objects are deleted only after the
  DB flush succeeds; a persistence failure cleans newly staged uploads instead.
- **Image failure is per-tour atomic and never fails a crawl.** Any failed download leaves
  that tour's previous gallery and mapping intact, while `images.mirror` field health
  records the miss alongside `destination.resolution`. Image HTTP uses the crawler's
  timeout/retry/User-Agent policy. The first crawl now performs sequential network I/O;
  unchanged URLs are never conditionally revalidated, and budgeting awaits measurement
  on a real pilot rather than a guessed cap.

- **The form has one accommodation model, not duplicate hotel fields.** The agency first
  chooses no hotel/unknown, one hotel, or several hotel options. A single hotel is the
  first option row; switching to several preserves it and adds rows rather than asking for
  the same hotel and price twice. When option rows carry prices, `applyTourPricing` turns
  the parent price into their min→max range. Switching models clears stale denormalized
  hotel/range fields before applying the new set.
- **Create/edit is a three-stage review flow:** basics → accommodation and price → photos
  and review. An active agency's final action says «ثبت و انتشار» rather than hiding the
  public consequence in a note below a long modal. Duplicating a tour creates a new manual
  row, keeps reusable package content, clears dates and source URL, does not alias photos,
  and starts fresh capacity confirmation history. A crawled tour may be used as that manual
  template without making the crawled row editable.

#### One overview, not four filtered lists (2026-08-28)

`GET /agencies/me/overview` answers the front door's whole question in one agency-scoped
read: how many tours are ready or listed, where they came from, which need work, and
whether reading the website still works. Before it, `/agencies/me` carried
`lastCrawledAt` plus a lifetime tour count — a number with no public, active or quality
meaning, and a timestamp that a *newer failed* attempt left untouched, so a site that had
stopped being readable still reported the day it last worked.

- **Counts, never a list.** Six aggregate queries over the caller's own rows
  (`agency.overview.service.ts`). The dashboard needs numbers; loading an agency's
  inventory to length it grows with them, and four filtered `/tours/me` calls would
  duplicate the query work and still not carry the crawl state.
- **«آماده انتشار» is the public rule with one clause removed.** `readyForListing` is
  `publicVisibilityWhere()` with its `agency: { status: active }` key replaced by the
  caller's id — derived, not restated, so the count and what the public listing actually
  selects cannot drift (§2.7's rule for `tourListingBlocker`, applied to the aggregate).
  `publiclyListed` runs the complete rule, so a pending or suspended agency reads zero
  while its ready count stays whole: their tours are finished, their account is not.
- **The counts overlap, and their names say how.** `needsAttention` is a quality subset of
  ready (the `MyTour.qualityIssues` rule as a query, so the number and the list it links
  to agree); `fromWebsite` + `manual` partition it; `awaitingSourceConfirmation` counts the
  `candidate_removed` rows *inside* it, which stay ready and stay listed while we look
  again.
- **One bounded word for the whole reading pipeline.** `websiteSync.state` is
  `awaiting_setup` · `paused` · `never_run` · `queued` · `running` · `healthy` · `failed`,
  resolved in that order. Three internal machines — the channel's review status, the
  target's status, the job's status — collapse into one answer, because the agency's
  question is "are my tours being kept up to date?", not "what did the crawler do?". Job
  ids, target ids, recipes, selectors and the failure text stay on the operator's side, as
  `sourcePresence` does per row.
- **Set up, stopped, and broken are three different things.** A linked target with nothing
  scheduled is `awaiting_setup` (ours to finish), not a pause the agency caused. A pause
  names the hardest stop first: `agency` (suspended) over `consent` (withdrawn) over
  `operations` (rejected address, or a disabled schedule) — naming the switch they *can*
  flip when it is not the one holding them up is the more expensive lie. A paused sync
  reports no `nextRunAt` even while the cron stays registered, because the run it enqueues
  is refused at the gate before it reads anything.
- **A newer failure never erases the older success.** `lastAttemptAt` is the latest
  attempt whatever became of it; `lastSuccessfulAt` remains the target's completed-crawl
  timestamp. `CrawlJobService.latestForTarget` skips canceled runs — a job stopped before
  it read anything is not an outcome — and `latestResult` appears only for a *completed*
  attempt, carrying the lifecycle counters separately (`unchanged`, `rejected`,
  `candidateRemoved`, `removed`, `reactivated`). The legacy `skipped` total is never split
  back into them: it is two numbers added together, and halving it would invent a
  measurement the run never made.

**One card, not two panels (2026-08-28).** The front door renders that response as a single
«وضعیت تورهای شما» card under the header: the visibility statement, the supporting counts
that are non-zero, and — below a divider — the website channel's offer, its recorded "no",
or its sync state. The separate website status card is gone, and so is the inbox teaser
that held half of a two-column "what's next" panel for work Meta has not approved.

- **The statement is state-specific, not a labelled number.** «۱۲ تور» says nothing about
  whether a traveler can see them. Active reads `publiclyListed`; pending and suspended
  read `readyForListing` and name the *account* as what is holding them back; zero ready
  says so plainly whatever the status, because telling a pending agency that zero tours
  await approval names the wrong blocker.
- **The card owns the page's only primary**, always pointing at `/dashboard/my-tours` —
  never opening the create modal, which that route already owns along with its form state.
  A caller without `tour:write` gets a viewing label instead, asked by permission string.
- **Counted strings take two arguments**, `count` and a pre-formatted `value`. `count`
  selects the ICU plural form; `value` is the number as the locale writes it. A formatted
  number cannot select a plural (English said "1 tours"), and a raw one renders Latin
  digits to a Persian reader — one argument cannot do both jobs here.
- **`never_run` never shows a "last successful read".** That timestamp lives on the crawl
  target and can outlive the job rows the state is derived from; printing both would put
  two contradictory claims one line apart.
- **The overview is its own request with its own `DataView`.** A failure replaces the card
  and nothing else — header, checklist and Instagram stay usable, and retry refetches only
  `/agencies/me/overview`.

### 2.8 Team membership (2026-08-14)

The deferral in §6 ("one owner is right at 3–5 founding agencies") ended when the first
agency needed a colleague in the panel. What landed is membership *and* the authorization
seam the shell had been living without — every agency-facing route used to resolve its
agency through `findByOwner(user.id)`, in 24 places.

- **A membership is a role row, not a new table.** `RolesEntity` gained a nullable
  `agency`; the row is a platform role when it is null and an agency membership when it is
  set. `Role` was trimmed to `admin`, `user`, `agency_owner`, `agency_member` — the unused
  `owner`/`manager`/`member`/`guest` values are gone, along with `RoleHierarchy`. Prefixed
  names on purpose: in a table holding both kinds, a bare `owner` is a value whose meaning
  depends on another column.
- **A pending invitation is that same row**, `invitationStatus = PENDING`, and only
  accepted rows grant anything. Inviting creates the account if it doesn't exist
  (as `UserService.inviteUserByRole` already did) and the row is claimed at the invitee's
  next sign-in — the shared `AuthService` sign-in tail calls
  `AgencyMemberService.acceptPendingInvitations`, which the auth README had claimed
  happened since long before it did. No link to lose, no second signup, no separate table.
- **An invitation names a phone or an email, never both** (2026-08-27). The two identities
  are independent accounts, not a link (§ the email/Google sign-in decision: no account
  linking in v1), so naming two identifiers would mean two possible rows for one
  membership; the route refuses that with `agency.invite.identity_required`. Acceptance
  needed no change at all: `acceptPendingInvitations` is keyed on the user id, so an
  email-invited colleague is claimed by an email code or by Google exactly as a
  phone-invited one is claimed by an OTP. Delivery needed none either — the invitation was
  already an escalating event, and the dispatcher sends it as email to a row that carries
  an address and as SMS to one that does not. An invited address is stored without
  `emailVerifiedAt`: it is an unproven claim until its owner signs in with it. Platform
  invitations (`UserService.inviteUserByRole`) stay phone-only.
- **Routes name capabilities, roles map to them in code.** `agency.permissions.ts` holds
  `AgencyPermission` and `AGENCY_ROLE_PERMISSIONS`; adding a role is one enum value plus
  one map entry. A numeric hierarchy was rejected: it answers "senior enough?" when the
  route asked "may they publish?", and it cannot express a role that is more trusted in one
  dimension and less in another. The line drawn today is the one E4 already drew with its
  separate doors — identity, website consent, the Instagram connection and who else has
  access are the owner's; tours and the calendar are the member's. Opening a tour to sales
  partners (`PARTNER_OFFER_WRITE`, E10-2) is also the owner's, because it commits the
  agency to commercial terms ([Agency offers](partner-sales.md#agency-offers)).
- **Two guards, one composed decorator.** `@AgencyScoped(...)` applies
  `JwtAuthGuard → AgencyContextGuard → AgencyPermissionsGuard` together so it cannot be
  half-applied, and handlers take `@CurrentAgency()`. The agency is resolved from the
  caller's membership rows — which `jwt.strategy` has already loaded — never from a body
  field or path parameter: §2.1's "different door" guarantee only holds if a route that
  forgets a guard fails closed. A user may belong to multiple agencies; `X-Agency-Id`
  disambiguates them and a single membership needs no header.
- **The panel carries both axes, separately** (2026-08-18; workspaces 2026-12-03). The
  shell's one control holds a workspace section and an agency section. A **workspace**
  (`agency`, `partner` or `admin`) chooses which menu the shell shows and grants nothing:
  `RoleProtectedRoute`, the API guards and the agency permission list decide access. An
  account has `admin` with an accepted platform `admin` role, `agency` with an accepted
  membership, and `partner` when it owns a partner, in any status and whatever its platform
  roles (2026-12-10). That is the rule the API applies: the `partners/me` routes resolve the
  partner from the session user and ask for no role, so the panel requires none either. The
  route decides the active one only when the account holds it (2026-12-04); an agency or
  partner route it does not hold is never rendered, and the shell sends the account to the
  public form that creates it (`e7-public-site.md` §Sign-in and landing). Profile and Notifications
  keep the last workspace (`last-workspace` in localStorage, cleared on sign-out), then fall
  back to the first the account has in the order admin, agency, partner. Choosing a
  workspace never writes auth state (2026-12-10): `selectedRole` stays the account's
  platform role and filters no menu, and the shell reports the open workspace to analytics
  as its own `workspace` tag (`dashboard.hook.use-workspace.ts`, `dashboard.layout.tsx`).
  `selected-agency` (localStorage, read by the fetcher at request time because `fetcher` is
  not a hook) decides only whose data the agency routes return. Choosing an agency cannot
  change the visible routes, which is the same rule §2.8 states for `RolesGuard` — an agency
  role that could gate navigation would hand the owner of any agency whatever a platform
  role unlocks. Each section renders only with two or more options, and the agency section
  only in the `agency` workspace.
  The selection is resolved from the role rows the login response and the profile already
  carry, so it is stored before the first agency-scoped request. Switching purges every
  agency-scoped SWR entry and revalidates it — the keys are bare URLs with nothing in them
  to distinguish two agencies — and lands on `/dashboard`, because a detail route addresses
  a row the new agency cannot see. `/auth/profile` and `/agencies/memberships` are exempt:
  they answer *who am I* and *which agencies*, not *what does this agency have*.
- **Membership is readable by name** (2026-08-18). `GET /agencies/memberships` returns the
  caller's accepted memberships as `{ agencyId, name, status, role }`, sorted by name, so a
  chooser can label the agencies whose ids `/auth/profile` already carries. It is the one
  agency route deliberately outside `@AgencyScoped()`: that chain's `AgencyContextGuard`
  asks a caller with several memberships to name one, which is exactly the caller this
  endpoint exists to serve — `JwtAuthGuard` alone, reading only the caller's own rows.
  Pending invitations stay out: the context guard rejects them, so offering one as a choice
  would be offering a `404`. Enriching `/auth/profile` instead was rejected — that response
  is unwhitelisted and reshaping it would leak our internal agency fields.
- **`RolesGuard` answers platform questions only.** It now ignores scoped rows (`!agency`)
  and throws if a route passes an agency role to `@Roles()`. Without that, a route written
  `@Roles(Role.AGENCY_OWNER)` would admit the owner of *any* agency — a cross-tenant hole
  that type-checks and reads fine in review. It also stopped accepting `PENDING` rows,
  which it always had.
- **Platform access is an administrator grant, not an agency-style invitation.** The
  admin users surface creates `admin`/`user` rows as `ACCEPTED`; the recipient still
  proves possession of the granted phone or email through normal sign-in, but there is no
  second acceptance step or message. The surface separates these platform grants from
  read-only agency-membership context, exposes legacy pending rows for cancellation, and
  removes roles rather than deleting user accounts. A current administrator cannot revoke
  their own admin row, and the API refuses to remove the final active administrator.
- **A row must be coherent with its scope.** A check constraint refuses `agency_owner`
  with no agency and `admin` with one; `isAgencyRole()` is the same rule in code.
- **Ownership transfer is its own route**, swapping the role on two rows in one
  transaction. There is no role-change endpoint: with two roles and ownership moved by
  transfer, a `PATCH` could only set the role a member already has. Add it with the third
  role. The owner cannot be removed and cannot leave — they transfer first.
- **The panel hides by permission string, never by role.** `/agencies/me` returns
  `membership: { role, permissions[] }`; the client's `hasPermission(RoleHierarchy)` helper
  is gone and `hasAnyRole` now filters to platform rows, so an agency membership can never
  light up an admin route or the `admin` workspace.

### 2.9 Provisioning a real agency's crawl (2026-08-17)

§2.6 gated linking on acceptance but left the act itself on the crawler screen, where an
operator re-selected the agency, retyped its name and URL, created the target, linked the
channel, created and activated a recipe, then opened a second modal to schedule it. Five
calls, on a screen that knew nothing about the decision that authorized them — and a
second onboarding route competing with the review queue.

**Fix: one admin door, keyed on the channel** — `GET/POST
/extraction/agency-websites/:channelId/setup` (`extraction/provisioning/`). The channel is
the record carrying consent, the acceptance decision, and the address, so binding the route
to it is what stops those three from being supplied separately and disagreeing. The only
input is the hand-written recipe; `siteKey: agency-site`, the target name, and the base URL
are derived.

- **This answers §6's "auto-creating a `CrawlTarget` on submit" deferral, differently.**
  Not on submit — on approval *plus* a supplied recipe. The objection there was that a
  recipeless target is noise; requiring the recipe is what removes it, and the target now
  reaches `READY` in the same act (recipe activation already did that flip, §2.6).
- **Composition, not re-implementation.** Linking goes through `AgencyService.updateChannel`
  so the acceptance gate has one enforcement point; the spec goes through
  `ExtractionRecipeService.validateSpec` so client and store cannot disagree about what is
  valid. `CrawlScheduleService` is exported from `CrawlerModule` for the schedule half.
  `ExtractionModule` imports `AgencyModule` — one-way, nothing under `agency/` knows about
  extraction, so no cycle.
- **Order is the contract.** Spec validated first (a bad recipe leaves no target), target
  before link (linking is what the gate guards), recipe activated before the schedule (a
  cron pointing at an unrunnable target fails at 3am instead of the form failing now).
- **Idempotent, and completes rather than duplicates.** Repeating a successful POST returns
  the same target, recipe, and schedule; retrying a partial setup creates only the missing
  pieces. An *existing* schedule is never overwritten — it may be a deliberate pause.
- **Setup never enqueues a crawl.** The enabled default (`0 */6 * * *`, `Asia/Tehran`, fixed
  here because the reviewer is deciding about an address, not tuning cadence) or an explicit
  "run now" starts reading. Setting a site up and reading from it stay separable acts.
- **The stale link is checked before eligibility and named in its own words.** A moved
  address resets the review, so a mismatched target almost always also reads "not approved";
  naming *that* would send the operator to re-approve the new address, which does not clear
  the mismatch. The target is never re-aimed automatically — §2.4's rule, at a new door.
- **What exists outranks what blocks, in the GET projection.** Withdrawing consent or
  rejecting an already-linked address does not unlink it, so reporting the blocker *instead
  of* the target would hide the crawl from the only person who can stop it.
  `crawlConsent`/`reviewStatus` travel on every response, and the review modal renders the
  warning beside the summary rather than in place of it. Since §2.10 landed the rejected
  case is also *stopped* — schedule disabled, runs refused by the gate — but the target is
  still shown, because it is still linked and still the thing an operator has to decide
  about.
- **The crawler page is now operations-only.** `AddTargetModal` lost its registered-agency
  mode and is «افزودن سایت آزمایشی» alone (the §2.4 آژانس آزمایشی path, unchanged and still
  self-accepting). `linkBlocker()` and the `/agencies` picker it fed are gone with it.

### 2.10 Suspension and stop semantics

Suspension is a platform stop, not only a public-listing state. A suspended agency must not
be publicly listed, crawled, publish to Instagram, or perform agency-scoped write actions.
Authentication and read-only panel access remain available so the state and recovery path
can be explained. These gates are hard-coded initially; configurable per-capability
suspension can be considered later if a real case needs it.

Rejecting a website that is already linked must stop its crawl as well. Keeping ingestion
running after the operator has rejected the address contradicts the review decision.

**Enforced (2026-08-18) at four points, each in the layer that owns the act:**

- **Public listing** — already covered before this slice: `tour.visibility.ts` selects
  `agency.status = active`, in the list *and* the detail query, so a suspended agency's
  tours 404 by id rather than merely disappearing from browse.
- **Agency writes** — `AgencySuspensionGuard`, third in the `@AgencyScoped()` chain. The
  route's own capability list decides: `SUSPENSION_SAFE_PERMISSIONS` names the read
  capabilities that survive, and everything else is refused with 403. An **allow-list**, so
  a capability added later and forgotten is refused while suspended — a stop whose
  block-list can go stale is not a stop. Routes requiring *no* capability (signup, "leave
  this agency") are not acts performed for the agency and are untouched.
  No exemption is made for the agency's own off switches (withdrawing crawl consent,
  disconnecting Instagram): while suspended nothing is crawled, published or auto-replied
  anyway, so an exemption would protect nothing and would be a second, weaker definition of
  what suspension means.
- **Crawling** — a `CrawlGate` registered per `siteKey`, the third engine extension point
  beside providers and sinks. The engine asks "may this target be read?" at both doors a run
  can come through — `CrawlJobService.enqueue` (cron tick, "run now", provisioning) and the
  worker before it opens a browser, so a stop recorded while a job sat in the queue cancels
  that job instead of crawling. `extraction/provisioning/agency-site.crawl-gate.ts`
  registers the `agency-site` answer and delegates to `AgencyService.crawlBlockReason`,
  which reads the live agency status and review status rather than a flag mirrored onto the
  target: a copy the crawler holds is a second answer to "may we read this site?", and the
  first time the two disagree it is the copy that wins, silently.
- **Publishing** — `PublishingProcessor` fails a claimed post with the new
  `PublishFailureReason.AGENCY_SUSPENDED` before it touches a token, and
  `CommentAutoReplyProcessor` refuses before matching a keyword or writing a claim row. A
  definite failure, not a silent skip: the post stops being due, the planner says why, and
  re-arming it is the agency's act once the suspension is lifted.

The recurring half stops with the decision as well: suspending an agency and rejecting a
linked address both disable the target's schedule, so the cron is unregistered rather than
erroring against the gate every six hours. Neither **unlinks** the target — unlinking is an
operational act (§2.4) — and neither reverse re-enables a schedule: reactivating an agency
or accepting a new address leaves restarting the crawl to a person on the crawler page, who
can see what they are starting. A paused schedule may equally be an operator's own setting.

## 3. Surfaces

| Route | Job |
|---|---|
| `/dashboard` | Front door — agency name + status, then the tour overview (§2.7) carrying the page's only primary action, then setup checklist and Instagram publishing. A bookings card (`dashboard.component.bookings.tsx`) leads the overview while a booking waits on the agency — it has a deadline — and follows it otherwise; it is absent for an agency that has never had a booking ([partner-sales §Bookings](partner-sales.md#bookings)) |
| `/dashboard/agency` | Identity: name, phone, licence. Edits only: the agency is created on the public `/for-agencies/register`, whose form also takes the website **address** (§2.4) |
| `/dashboard/agency/instagram` | Connect / reconnect / disconnect, health, expiry, scopes; handles `?result=` |
| `/dashboard/agency/website` | Website channel: add/edit address, toggle crawl consent, review state |
| `/dashboard/profile` | The signed-in operator's personal name, avatar, and sign-in phone. It never collects agency or legal-entity identity; that belongs to `/dashboard/agency`. Same form as the public `/profile`. |
| `/dashboard/my-tours` | «تورهای من» — operational views over crawled + hand-entered tours; capacity, add/edit/duplicate, and website correction (E4-4) |
| `/dashboard/agencies` (admin) | «آژانس‌ها» — the agency directory: every agency, searchable by name, phone, owner or website, defaulting to «همه». The two queues (awaiting activation; unreviewed websites) are filters on it. Rows open the detail page; filter and search travel on the link and back. «افزودن آژانس» creates one with its manager (§2.5) and opens its detail page |
| `/dashboard/agencies/:id` (admin) | One agency (`GET /agencies/:id`): details, manager (with «ویرایش مدیر», hidden for a staff-account manager, and «تغییر مدیر» / «تعیین مدیر»), tour counts and website sync (the agency's own overview read model), team, Instagram — beside the two decisions, each with its own footer. Replaced the review modal |
| `/dashboard/inquiries` (admin) | Demo/contact requests from `/for-agencies`, with reversible follow-up status and one internal note (E7-6) |

**One destination, three tabs (E4-11).** Identity, Instagram and the website channel are a
single sidebar entry («آژانس من») with a tab strip, because between them they answer one
question: who is my agency, and what is it connected to. They were three rows sitting at the
same level as the screens an agency works in daily — with the website one separated from its
siblings by «تورهای من» and «تقویم انتشار».

Nested routes, not tab state: the OAuth callback returns to a URL and must land on its own
tab, and the checklist links straight to a step. Each tab keeps its own form and its own
endpoint, so §2.4's rule is untouched — the danger was ever *one* form whose save carried
both an identity edit and a change of crawl consent, and three routes with three submits
cannot do that. `/dashboard/instagram` and `/dashboard/website` remain as redirects
(forwarding `?result=`) so bookmarks and any grant in flight across the deploy still land;
`instagram.oauth.controller.ts#back` now points at the new path directly.

The sidebar and drawer show the active workspace's routes (§2.8), then the account routes
(my bookings, profile, notifications). Without a membership, `agency` offers only the
overview and «آژانس من». `partner` offers the sales partnership page and, once approved, the
storefront. The lists live in `workspaceRoutes` (`dashboard.constants.route-groups.tsx`).

**The phone's bottom bar belongs to the workspace, and it is a priority list, not a filter**
(2026-08-16; workspaces 2026-12-03). Five destinations is the whole budget, so each workspace
gets its own set in `bottomNavRoutes`, and an account with none gets my bookings and profile.
One shared list filtered by role was the first build, and filtering is what broke it: the
admin-only middle items vanished for an agency while the screens it works in stayed behind
the drawer. The administrator's set has no پیشخوان, because `/dashboard` is an agency route
and opening it would switch the menu. The sets pass through the same visibility predicate
the drawer uses and are capped at five, so a configuration mistake cannot render a dead route
or a sixth item. Notifications is omitted from all of them because the navbar already carries
it on every screen; the drawer remains the complete navigation for everything else.
The agency set puts Bookings second (2026-12-10): a booking waiting on the agency has a
deadline, so the bar and the sidebar carry its count (`useNavBadges`, refreshed every two
minutes and after each decision). Without Instagram, planner and inbox drop out and
«آژانس من» keeps the fifth slot; with it, «آژانس من» moves to the drawer. Five items share
the bar's width equally and keep their labels on one line.

## 4. Backend build surface

- `src/libs/crypto/` — `TokenCipherService` + global `CryptoModule`.
- `src/agency/` —
  - `agency.entity.ts`: `status`, `statusReason`/`statusChangedAt`/`statusChangedBy`,
    `websiteDeclinedAt` (E4-11).
  - `agency-channel.entity.ts`: `optIn`/`consentAt`/`crawlTarget`, `review` (JSON, Tier-0),
    `reviewStatus` (indexed enum) + `reviewedAt`/`reviewedBy`/`reviewNote`.
  - `agency.website-url.ts` — `normalizeWebsiteUrl` + `IsWebsiteUrl` validator.
  - `agency.service.ts` — self-service: `findForUser`/`findForUserSingle`/`createForOwner`/`updateIdentity`/
    `recordInstagramChannel`/`setWebsiteChannel`/`clearWebsiteChannel`/`countChannelTours`;
    admin: `listForReview` (4 bounded queries, not N+1; `created_at, id` order so ties don't
    reshuffle the queue; a `websiteReview` filter resolves channels first and narrows the
    agency query), `findInstagramAccount`, `changeStatus`, `reviewWebsiteChannel`.
    `resetWebsiteReview` is private and is the single place the "a review belongs to an
    address" invariant lives. `listChannels` populates `crawlTarget` and `reviewedBy`.
  - `agency.me.controller.ts` — `/agencies/me` (+ `/overview`, `/website`,
    `/website/declined`), agency-scoped.
  - `agency.overview.service.ts` + `dtos/agency-overview.dto.ts` — the front-door read
    model: six bounded tour aggregates derived from `tour.visibility.ts`, and the bounded
    `websiteSync` state. The one place that reads across channels, tours and crawl runs; it
    composes their owners and adds no rule of its own beyond the boundary.
  - `crawler/jobs/crawl-job.service.ts#latestForTarget` — newest non-canceled run of one
    target, exported from `CrawlerModule` for that projection.
  - `agency.controller.ts` — `/agencies` admin CRUD + channels + `GET ?status=` +
    `GET ?websiteReview=` + `PATCH :id/status` + `PATCH channels/:id/review`.
  - `dtos/agency-me.dto.ts` (whitelist projection incl. website), `dtos/agency-review.dto.ts`
    (admin projection incl. `notes`, decision history, website review state; `ReviewWebsiteDto`
    uses `@ValidateIf` for the approve/reject asymmetry).
- `src/tour/` (E4-4) —
  - `tour.me.controller.ts` — `/tours/me` (list, create, `PATCH :id`, `PUT :id/availability`,
    `PUT :id/seats`, `PUT :id/variants/:variantId/availability`, `POST :id/images`,
    `DELETE :id/images`),
    agency-scoped; registered ahead of `TourController` in `tour.module.ts`.
  - `tour.service.ts` — the two gates are the model in code: `getOwnOrThrow` for capacity
    (both kinds), `getOwnEditableOrThrow` for content (409 on crawled). Then
    `listForAgency` / `createOwnManual` / `updateOwnManual` /
    `setOwnDeparturesSoldOut` / `setOwnVariantSoldOut` / `setOwnSeatCapacity` /
    `addImage` / `removeImage`, each delegating to the existing
    write path so manual entry and admin entry can't diverge. `syncVariants` is the
    merge-by-`variantKey` that replaced the old destroy-and-rebuild.
  - `tour.availability.ts` — whether a date or tour is sold out, as a predicate and as SQL.
  - `tour.asset.service.ts` — validate, store under `tours/agency-{id}/`, and a delete that
    provably stays inside the caller's folder. `TOUR_IMAGE_*` constants in `tour.constants.ts`.
  - `tour.visibility.ts` — the public-listing rule in both its forms; `tour.public.service.ts`
    now reads its query from here.
  - `dtos/my-tour.dto.ts` — `MyTour` projection + `MyTourFieldsDto` (what an agency may set).
  - `tour.sink.ts` — capacity guard: extraction stops writing `soldOut` once
    `soldOutConfirmedAt` is set.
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

Domains under `src/app/[locale]/dashboard/`: `agency/` (with `agency/instagram/` and
`agency/website/` nested inside it since E4-11), `my-tours/`, `agencies/` (admin) — standard
conventions (`*.types.ts`, `*.api.ts` with SWR helpers, `*.component.*.tsx`, `DataView`),
plus `dashboard.component.setup-checklist.tsx` in the shared shell. `agency/layout.tsx`
holds `ProtectedRoute` + `DashboardLayout` + the tab strip for all three, so the pages below
render only their own content.

- `/agencies/me` and `/instagram/account` return **envelopes**
  (`{agency: … | null}`, `{connected, account}`), so "not set up yet" is an ordinary
  rendered state, not a `DataView` empty branch.
- Codes on the server, localized wording in the message catalogs — the split used by the
  Instagram `?result=` callback, the website's `websiteState()`, and Tier-0 labels.
- `agency/website/website.types.ts` derives `none` / `awaiting-consent` / `in-review` /
  `approved` / `needs-coordination` / `linked` / `paused` from the server's
  `{crawlConsent, reviewStatus, linked}` facts (§2.6). It exports **tone only**
  (`websiteStateTone`); the words live in `dashboard.websiteStates` in the catalogs. Until
  E4-11 it hardcoded Persian `label`/`body` *while* the catalog carried its own copy of the
  same labels — two sources for one state, and `/en/dashboard/website` rendered Persian
  throughout. The Instagram surface had the same gap and was converted with it.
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
- `my-tours/` (E4-4) — a row list, not the admin table: the reader is phone-first and RTL,
  and both things they came to do (recognise the tour, tap «پر شد») must fit without a
  horizontal scroll. Each row shows identity, price, capacity, a tour-level blocker or
  missing-details chip, and the next date's seats left. Its only action is «پر شد», which
  marks every open date full and offers a ten-second undo that reopens only the dates it
  changed. A sold-out tour with one flagged date reopens there; any other opens its page,
  because which date or hotel to open is a choice. Its title link is stretched over the row to open `/dashboard/my-tours/[id]`
  (`GET /tours/me/:id`). Everything else about one tour lives on that page: visibility and
  its reason in the header, with a «تکمیل» chip only while the tour is sold out; one
  availability section with a row per date (one question — can it still be sold, and how
  much): an «باز برای فروش» switch that saves at once, a seat count with its own save, and
  booked and left seats linking to that date's bookings. A date full through bookings keeps
  its switch on and says to raise the count. There is no tour-level status to set. Hotel
  options carry the same switch, for every date. Then trip facts and photos; and a side column with the partner offer's terms (rate,
  partner earnings per traveller, open/closed date, accepted policy — all from
  `GET …/partner-offer`) and source/freshness notes. Each content section opens the one tour form
  at the step that holds it; a new or duplicated tour opens its page after saving. Rendering reuses `libs/format/format.tour.ts`, already shared with the public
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
- `agencies/agencies.component.crawl-setup.tsx` — the provisioning section (§2.9), rendered
  *inside* the website block and after its footer, because the address it configures is the
  one just decided on. It is absent entirely for pending and rejected addresses: the review
  controls directly above are the whole answer there, and a second block restating them
  reads as a step the operator has failed to complete.
- `crawler/crawler.component.add-target-modal.tsx` — test-website creation only since §2.9.
  The registered-agency mode, its `/agencies` picker, and `linkBlocker()` are gone; a real
  agency is configured from its own review row, where the consent and acceptance records
  live. The form states that it creates test data, in place, before it creates any.

- `crawler/page.tsx` — one header plus one result panel with Websites / Recent runs /
  System health tabs, and targets as the dashboard row list rather than equal-height cards.
  Browser health is quiet in the header; resource gauges moved under System health. The
  empty state names the action it cannot itself offer and links to agency review.
- `crawler/crawler.component.recipes-modal.tsx` — also where a recipe is *written* since
  2026-08-17. It could only ever judge versions that already existed, so correcting a live
  recipe meant leaving the product for `curl`; the setup form (§2.9) creates the *first*
  version and is deliberately not offered again once configured. A new version starts from
  an existing one ("Edit as new version" seeds the textarea with the stored spec) and lands
  as a **DRAFT** — replacing what a schedule is about to run is the row's own Activate
  button, beside the gate result that should inform it. Not the deferred code editor or
  diff UI: a textarea, a JSON formatter, and the schema's per-path errors.

## 6. Remaining product work

This table is intentionally limited to product/code work that changes the agency shell.
Deployment proofs and provider operations belong in state/release documents, not here.

| Work | Status / trigger |
|---|---|
| Token refresh job | Before agencies depend on unattended publishing beyond token expiry. |
| Deauthorize + data-deletion callbacks | With E2-M1 and the conversation store. |
| E4-5 leads report | With E2-M4 and the lead seam. |
| Deleting a hand-entered tour | When needed; first decide how existing `ScheduledPost.tour` references behave. |
| Photo cover/reordering and upload transcoding | When real uploads show the current first-photo/5MB constraints are insufficient. |
| Variant-level currency, price basis and flight type | Only when an agency has an option that cannot inherit the tour-level values. |
| Tier-1 scorecard, approval expiry and crawl health | With the extraction repair loop and observed failure signals. |

## 7. Verification status

Implemented E4 slices have type-check/lint and focused development coverage for:

- owner/admin isolation, route ordering, required activation reasons, and single-use OAuth
  state/callback outcomes;
- website URL containment, consent transitions, review reset on address change, separate
  website/agency decisions, and link-only-after-approval;
- registered-agency channel → crawler target → crawl time/tour count end to end;
- own-tour projection/isolation, manual-content versus crawled-content guards, public
  visibility, and confirmed capacity surviving recrawls at date and variant level;
- variant merge preserving IDs/capacity, owned image storage and deletion boundaries,
  mirrored-image reuse/failure isolation.

The §2.10 stops were verified against the running dev API rather than by tests
(2026-08-18): reads answered while writes returned 403 across agency, tour, planner and
Instagram routes; a suspended agency's tour 404'd publicly by id; enqueue refused at both
crawler doors with the reason, and jobs already queued when the suspension landed were
canceled carrying it; rejecting a linked address disabled its schedule and refused the next
run. The publishing and auto-reply stops are covered by type-check and inspection only — a
published post cannot be deleted on this API variant, so that path is not exercised against
a real account.

## 8. Remaining discovery

The previous product questions are resolved in §§2.1, 2.4, 2.6–2.8 and 2.10. The
notification model — recipients, channels, preferences and which events merit an alert —
was the second follow-up and is decided in `engine/notifications.md` (2026-08-18). One
remains:

- the definition and response workflow for an extraction discrepancy.

Do not infer that answer in code or UI copy. Once product/operations supplies it, record
the decision in the owning section and write an atomic task brief.

## 2026-10 launch availability

The 2026-10-30 founder-approved launch is tours, traveler requests and manual agency
follow-up. This section supersedes older setup text that makes an Instagram connection
part of readiness. E4-12 and E4-13 feature-demand capture are implemented. Product gates
are in `../product/mvp.md`.

### Server-owned production availability

Use one effective availability service: `INSTAGRAM_ENABLED` is false unless exactly
`true`; enabling also requires a valid nonfuture UTC `INSTAGRAM_ACTIVATED_AT`. A minimal
public `GET /product-capabilities` returns only `{ instagram: boolean }`, never
approval/credential details. The flag defaults off in every environment, and the application
can boot without Instagram credentials. An invalid enabled cutoff logs an actionable
configuration error and remains unavailable.
The browser consumes that result rather than maintaining an independent feature flag.
Membership authorization and account-grant health remain separate, additional checks.

Unavailable direct operations fail with coded 503 `instagram.feature.unavailable` before new assets,
claims or outbound work. Enforce this at operational APIs, transport boundaries,
dispatchers and workers, including explicit publish-now and already queued work. OAuth
callbacks consume returning state without exchange while off. Purely stored/scoped
history reads, local disconnect and verified erasure remain available; static profile
links and manually recorded Instagram source labels do not imply a connection.

Disabled webhook POSTs still verify the raw signature, then acknowledge without inbound
content extraction/persistence/queueing or logging. Invalid signatures remain rejected;
GET challenge verification remains token-checked. This intentionally unsupported intake
must not be advertised as loss-free or replayable customer demand.

Do not publish an old backlog on activation. Never-attempted scheduled rows are quarantined
with typed `feature_disabled`; a claimed/ambiguous attempt keeps the existing interrupted/
check-Instagram recovery. Enabled dispatch and worker entry also quarantine rows whose
immutable creation time precedes the configured cutoff, covering an off period with no
running process. The cutoff stays stable on ordinary restarts and advances only on
intentional reactivation. Historical pre-cutoff rows require an explicit fresh compose,
not a retry that bypasses the cutoff; eligible post-cutoff retry semantics remain intact.
Reconciliation uses conditional updates and does not increment attempts or emit
notifications. Published and already-failed history is preserved. Stop old Instagram workers
and run migration `Migration20261109191138` before starting new processes; it extends the
failure-reason check constraint. No per-post activation epoch or rollout platform is needed.

Dashboard readiness requires only the agency profile; website setup is optional and
Instagram never counts toward completion. While off, it makes no Instagram health request
and does not ask for a connection. Capability loading/error hides operational actions
(including stale cached availability after an error) without blocking agency/tour screens. Sidebar/bottom navigation, agency tabs, direct links and public pitch agree:
operational destinations are unavailable, independent tour/manual work keeps loading,
and future-feature demand is a quiet optional entry. The public description must reflect
what is actually released, not everything whose code exists. Flag/cutoff values agree
across deployment processes; real enabling is a founder-controlled release after demand
review and applicable Meta approval, never an automatic result of interest totals.
The initial switch exposes the whole otherwise-authorized Instagram bundle; that bundle
must be covered by the founder's evidence/approval decision. It is not a per-feature
rollout system. A later publishing-only release requires a separate availability change.

### Agency feature-demand evidence

E4-13 records one current interest relation per agency and fixed feature key:
`scheduled_publishing`, `manual_instagram_inbox`, `comment_to_dm`. Current interest may
be expressed or withdrawn, with optional problem/workload text, pilot intent, authenticated
member and timestamps. Source text and workload are self-reported. A member needs the
explicit agency feature-interest write permission; existing suspension rules still apply.

A future-feature page in the agency dashboard offers request/update/withdraw, reached
from unavailable states and a quiet entry. Public CTAs use agency registration and
safe return; no anonymous second waitlist or auto-submit. None of these actions connects
Instagram, establishes permission, counts payment intent or promises an activation date.

The platform gets a separate admin-only follow-up queue with current `new`, `contacted`,
`closed` state, actor/time and optional internal note. A substantive member update or
renewal reopens follow-up; identical retries do not. Keep `AgencyInquiry` demo/support
and traveler request records separate. Reuse their primitives/auth patterns, not meanings.

Evidence is a current snapshot: distinct active agencies per feature and across features,
pilot interest, contact state and problem/workload coverage, with the current active-agency
denominator and non-active cohorts distinguished. Multiple employees or requests for
several features cannot inflate the cross-feature agency total. Missing workload/pilot
information is unknown, not zero. Optional click events are a separate weak signal.
Readable interest/notes join verified removal and disappear from normal counts after
removal. The founder decides sufficiency from concrete need/commitment and independent
approval evidence; this model cannot change production availability automatically.

Implementation (`apps/core-api/src/feature-interest/`, 2026-11-11):

- `AgencyFeatureInterestEntity` is unique on `(agency, feature)`. A request inserts with
  `on conflict do nothing`, then the loser updates the winner's row under a row lock, so
  concurrent members and retries keep one row. `memberChangedAt`/`updatedBy` move only on
  a substantive agency change (interest, problem, workload or pilot differs); an identical
  retry writes nothing. Omitted optional text keeps its value; an empty string clears it.
- A substantive change sets follow-up back to `new`. The last admin actor/time
  (`followUpChangedAt`/`followUpChangedBy`) is kept as the record of what the team did.
- Member API: `GET /feature-interests` (agency read) and `PUT /feature-interests/:feature`
  (`feature-interest:write`, held by owners and members, refused while suspended).
  Withdrawing a feature with no record is 404. Admin API: `GET /admin/feature-interests`
  (feature, agency-name, interest, pilot and follow-up filters with limit/offset),
  `GET /admin/feature-interests/summary` and `PATCH /admin/feature-interests/:id`.
- The snapshot counts active agencies as the denominator and reports pending/suspended
  requests separately. Pilot `unspecified` and missing text are their own buckets.
- `FeatureInterestDataRemovalService.eraseAgency` is the internal removal primitive (no
  route): it clears problem, workload and admin note and stamps `erasedAt`. Erased rows
  leave every read, filter, follow-up write and count. A later explicit request starts the
  row over as a fresh `new` record; withdrawing an erased row is 404.
- UI: `/dashboard/features/instagram` (quiet sidebar entry, link from the unavailable
  Instagram state, never a setup step) and admin `/dashboard/feature-interests`. An account
  with no agency is sent to `/for-agencies/register?redirect=…`, and registration returns
  only to a same-app `/dashboard` path. Nothing is auto-submitted.
