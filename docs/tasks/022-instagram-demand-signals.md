# Task — Record each agency's demand for future Instagram capabilities

**Written:** 2026-10-30 · **Product backlog:** E4-13 (`docs/product/mvp.md`)
**Depends on:** implemented production availability boundary and existing agency membership
**Source:** Founder approval, 2026-10-30: launch without direct Instagram, collect demand
signals for those capabilities and activate only after sufficient evidence and Meta approval.

## 0. Working set

**Read:** both app guides; PWA design language shared/dashboard contracts;
`docs/product/mvp.md` first-launch learning and Instagram activation gates; the landed
availability contract in `docs/engine/e4-agency-shell.md` §2026-10 launch availability.
**Do not read:** crawler internals, future AI qualification, Instagram send implementation
or billing. No new external API contract is needed to record an agency's expressed need.

**Files and precedents.**

```text
apps/core-api/src/agency/agency.permissions.ts                      explicit agency capabilities
apps/core-api/src/agency/decorators/require-agency-permission.decorator.ts  caller-owned agency boundary
apps/core-api/src/agency-inquiry/agency-inquiry.member.controller.ts  authenticated identity derivation
apps/core-api/src/agency-inquiry/agency-inquiry.admin.controller.ts   separate platform-only list/update pattern
apps/core-api/src/agency-inquiry/agency-inquiry.entity.ts             current platform-contact data, not the interest model
apps/core-api/src/agency-inquiry/agency-inquiry.constants.ts          existing demo/contact/support meanings
apps/core-api/src/libs/orm/orm.entity.base.ts                         shared persistence base
apps/pwa/src/app/[locale]/dashboard/inquiries/                       admin follow-up/list precedent
apps/pwa/src/app/[locale]/dashboard/agency/agency.api.ts              current membership/read contract
apps/pwa/src/components/dashboard/dashboard.constants.route-groups.tsx  role-aware navigation entries
apps/pwa/src/app/[locale]/for-agencies/page.tsx                      truthful future-feature entry
apps/pwa/src/components/clarity/clarity.hook.use-tracking.ts          optional click events, not demand persistence
apps/pwa/src/messages/fa.json                                       interest labels, states and explanations
apps/pwa/src/messages/en.json                                       matching English keys
```

**Task-specific invariants.**

- A click, demo request, website enquiry or lead is not evidence that an agency requested
  a particular Instagram feature. A request is expressed interest, not a confirmed sale.
- Selecting a feature, describing a workload or volunteering for a pilot never connects
  Instagram, grants a permission, enables transport or promises an activation date.
- Interest is an agency-level record; several members/retries must not count as several
  independent agencies. Unknown workload or pilot intent stays unknown.

## 1. Outcome

An agency can say which future Instagram capability it needs, describe the actual work
behind that request and indicate willingness to join a pilot. The team can follow up on
those requests and distinguish curiosity, concrete needs and pilot commitments while the
working product remains tours plus manual request/lead handling.

## 2. Evidence and reason

[OBSERVED — code] `AgencyInquiry` stores public demo/contact and authenticated support
requests addressed to the platform team. It has an agency-name string and no typed feature
or agency relation. Repeated generic forms cannot establish distinct interested agencies.
Clarity initialization and custom-event helpers exist, but product-domain events are not
wired to this feature. Neither source currently provides durable per-feature demand.
No demand totals or agency interviews have been observed in this authoring session.

## 3. Decided behavior

- Add an agency-scoped `AgencyFeatureInterest` record under a focused feature-interest
  domain with a database uniqueness constraint on `(agency, feature)`. The fixed first
  feature keys are `scheduled_publishing`, `manual_instagram_inbox` and `comment_to_dm`.
  These describe requests for existing/later capabilities; none is advertised as live.
- Persist current expressed-interest state (`interested` or `withdrawn`), optional bounded
  problem text, optional bounded self-reported workload text and pilot intent
  (`unspecified`, `interested`, `not_now`). Keep created/updated timestamps and authenticated
  submitting/updating member. No follower count, credentials, customer transcript, automatic
  qualification score or mandatory workload claim is needed to submit.
- Use agency-scoped read plus a new `FEATURE_INTEREST_WRITE` capability for owners/members;
  derive agency and actor from the request. Expose current own records and idempotent
  upsert per allowed feature. Reject unknown feature keys and foreign IDs, and do not
  overwrite admin follow-up notes from a member payload. Current suspension rules apply;
  do not widen ordinary write access to implement this form.
- Keep platform follow-up separately recorded as `new`, `contacted`, `closed`, with optional
  internal note, changed-at and admin actor. A substantive agency change after contacted/
  closed reopens the item to new; an unchanged retry does not. Withdrawn interest stays
  visible as withdrawn history rather than an active request. A later explicit renewed
  request updates the same record and reopens follow-up, without inflating agency counts.
- Add `/dashboard/features/instagram` as the agency's localized future-feature page. Show
  the three capability descriptions and the agency's current requests with explicit
  request/update/withdraw actions. The form's primary action records interest; optional
  problem/workload/pilot controls are progressively disclosed. Show that the capability is
  unavailable and timing depends on demand and approval. A failed save preserves input;
  a success confirms only that the request was recorded.
- Link to that page from the unavailable Instagram state supplied by 020 and a quiet
  future-features entry, without putting it among required onboarding steps. A public
  `/for-agencies` feature-interest CTA takes an existing member to this page or uses the
  normal login/agency-setup path with a safe return. Do not create a second anonymous
  waiting-list form, auto-submit after login or require OAuth.
- Add an admin-only `/dashboard/feature-interests` list/detail using existing inquiry-list
  patterns, with filters for feature, agency, active/withdrawn interest, pilot intent and
  follow-up state, plus pagination and a working note/status action. Existing generic
  inquiry kinds and the traveler-request workflow remain separate; reuse primitives and
  auth patterns rather than relabeling their records or moving customer data between them.
- Show a clearly current snapshot per feature: distinct active-agency expressed requests,
  pilot-interested agencies, contacted agencies and supplied problem/workload coverage.
  State the current active-agency denominator and show pending/suspended agencies separately;
  count each agency once per feature. Across features also show the distinct agency total,
  not the sum of per-feature totals. Missing information is unreported, not zero workload.
  Submissions and workload descriptions are self-reported, not observed Instagram volume.
- Store requests and follow-up in our database; optional existing analytics may count entry
  clicks separately without placing problem text or identity into event tags. No external
  notification or automatic sales outreach is part of submission. Admin follows up through
  existing operational contact arrangements and explicitly records contacted status.
- Keep permission approval and the founder's go/no-go decision external to the count.
  Reports support that decision but never turn on the task-020 flag, claim payment intent
  from a pilot checkbox or represent a pending request as Meta approval. Agency deletion/
  verified removal erases readable problem/workload/admin-note content and excludes it
  from normal reads/counts; preserve only the application's needed opaque audit identity.

## 4. Scope

**In:**

- Typed agency-feature interest persistence/API, member request/update/withdraw flow,
  separate admin follow-up/current evidence snapshot, and honest unavailable-feature CTAs.
- One focused model/migration and optional permission entry; no new production dependency
  or analytics provider. Lead/request details are not copied into demand evidence.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Instagram connection, scheduling, messages, auto-reply or review submission | This task records demand while direct features stay unavailable |
| Automatic unlock, pricing, deposits, subscriptions or forecast revenue | The founder decides from evidence and separate approval |
| Anonymous prospect waitlist and additional contact collection | The first signal is attributable to an actual agency membership |
| Customer enquiries, lead creation or travel qualification | Task 021 and the manual lead sequence own those meanings |
| Email/SMS campaigns, automated outreach, sales pipeline or experiments platform | Existing admin follow-up is sufficient for the first cohort |
| Longitudinal demand analytics and inferred usage/employee ranking | Current expressed need is the evidence this slice can establish |

## 5. Decisions and blockers

Product choices are resolved. The implemented boundary supplies the unavailable-feature entry and independent
production gate. No Meta permission, Instagram account or demand threshold is needed to
implement or use the interest form. Founder approval and actual external access remain
necessary for later activation.

## 6. Verification bar

- An owner/member with no Instagram connection creates a per-feature request, updates it,
  withdraws it and renews it. Concurrent members and repeated identical submits retain one
  `(agency, feature)` record; no-op retries do not change follow-up or inflate counts.
  Foreign agency/record IDs, unknown feature keys and ordinary suspended write attempts
  respect the existing authorization chain. Member requests cannot alter admin notes.
- Admin feature/status/pilot filters and pagination return only the expected records.
  Contacted/closed actions preserve actor/time, substantive member updates reopen, and
  withdrawn rows are labelled and excluded from active-interest counts. Ordinary agency
  users cannot read another agency's problem/workload or platform follow-up notes.
- Seed one agency interested in several features and several members updating one feature.
  Verify per-feature and distinct cross-feature agency totals, current active-agency
  denominator, separate non-active cohort and unknown problem/workload/pilot coverage.
  No ratio or UI claims actual Instagram volume, payment, approval or live capability.
- At 390px/fa and 1280px/en, complete entry/login-return/request/edit/withdraw and admin
  follow-up with loading, empty, validation and save-failure states. Controls are labelled,
  focus is usable and failed input survives. No interest step is required for normal
  agency setup, tour management or manual lead handling.
- Verify the relevant agency/admin API calls separately and assert zero OAuth, Graph,
  publishing/message queue or customer-send calls. Generic AgencyInquiry kinds and the
  traveler-request intake keep their existing semantics. Verify erasure removes readable
  interest content from normal lists, admin views and counts.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Demand meaning, fields or count interpretation differs | `docs/engine/e4-agency-shell.md` agency feature-demand contract |
| Public future-feature entry changes | `docs/engine/e7-public-site.md` B2B feature claims |
| Interest capture becomes available | `docs/e2-state.md` current launch / Instagram demand evidence |
| E4-13 scope or future activation criteria change | `docs/product/mvp.md` evidence and Instagram activation gates |
