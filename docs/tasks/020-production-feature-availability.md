# Task — Launch tours and manual lead handling without an Instagram connection

**Written:** 2026-10-30 · **Product backlog:** E4-12 (`docs/product/mvp.md`)
**Depends on:** existing agency/public-tour surfaces; no Instagram permission or lead implementation
**Source:** Founder approval, 2026-10-30: launch the directory, traveler requests and manual
agency work first; activate direct Instagram features only after adequate demand evidence
and Meta approval.

## 0. Working set

**Read:** both app guides; PWA design language shared/dashboard contracts;
`docs/product/mvp.md` first-launch scope and activation gates; current connection/publish
and webhook contracts in `docs/engine/e2-engagement-agent.md`.
**Do not read:** future AI drafts, qualification, browser-crawler expansion or billing.

**Files and precedents.**

```text
apps/core-api/src/app.module.ts                                      shared ConfigModule and registered Instagram workers
apps/core-api/.env.example                                          documented runtime configuration
apps/core-api/src/libs/error/error.exception.coded.ts                coded service-unavailable response
apps/core-api/src/instagram/instagram.oauth.controller.ts            authorize/callback exchange and subscription repair
apps/core-api/src/instagram/instagram.account.controller.ts          stored connection read, local disconnect, repair
apps/core-api/src/instagram/instagram.controller.ts                  signed raw-body webhook ingress
apps/core-api/src/instagram/instagram.oauth.service.ts              OAuth transport boundary
apps/core-api/src/instagram/instagram.capability.service.ts         token validation/subscription transport
apps/core-api/src/instagram/instagram.publish.service.ts            publish transport boundary
apps/core-api/src/instagram/instagram.comments.service.ts           comment read/write transport boundary
apps/core-api/src/instagram/instagram.messaging.service.ts          messaging transport boundary
apps/core-api/src/publishing/publishing.controller.ts                compose/update/retry/asset actions
apps/core-api/src/publishing/publishing.dispatcher.ts                minute tick and explicit claimAndEnqueue
apps/core-api/src/publishing/publishing.processor.ts                 queued publish and ambiguous-result handling
apps/core-api/src/publishing/comment-auto-reply.processor.ts         persistence plus potential private-reply work
apps/core-api/src/engagement/engagement-message.processor.ts         queued DM ingestion
apps/core-api/src/engagement/engagement.controller.ts                comment history, refresh, reply/delete actions
apps/core-api/src/engagement/engagement-message.controller.ts        message history and manual DM actions
apps/core-api/src/publishing/publishing.constants.ts                 typed failure reasons and existing post lifecycle
apps/pwa/src/components/dashboard/dashboard.constants.route-groups.tsx  sidebar/bottom navigation
apps/pwa/src/app/[locale]/dashboard/page.tsx                         connection-dependent setup/readiness
apps/pwa/src/app/[locale]/dashboard/agency/agency.component.tabs.tsx  Instagram setup tab
apps/pwa/src/app/[locale]/dashboard/agency/instagram/instagram.api.ts connection SWR key and actions
apps/pwa/src/app/[locale]/dashboard/planner/                         direct-link planner surface
apps/pwa/src/app/[locale]/dashboard/inbox/                           direct-link inbox surface
apps/pwa/src/app/[locale]/for-agencies/page.tsx                      current available-feature and connect/publish pitch
apps/pwa/src/messages/fa.json                                       availability states and truthful launch copy
apps/pwa/src/messages/en.json                                       matching English keys
```

**Task-specific invariants.**

- Product availability is independent of membership permissions and an account's grant
  health. An owner with a valid token still cannot use an unavailable production feature.
- Static Instagram profile links and staff-entered source labels are ordinary references;
  they do not connect an account or call Meta and remain usable.
- Turning a feature off preserves stored history, tokens and replay-prevention evidence.
  It never proves that an already-started external request did not happen.

## 1. Outcome

An agency can register, manage its website/tours and use the manual request/lead workspace
without being asked to connect Instagram. Direct Instagram operations are unavailable in
the first production launch, including through old links, queued work and direct API calls.
The public description accurately presents the released product.

## 2. Evidence and reason

[OBSERVED — code] `DashboardPage` always requests Instagram state, combines its error and
loading with agency readiness, and includes connection in setup completion. Navigation
offers planner/inbox, the agency tab offers connection, and `/for-agencies` lists planner
as available with account/connect/publish steps. Instagram controllers, the dispatcher and
workers currently have no product-availability gate. A hidden menu therefore cannot enforce
the founder's release boundary.

The existing API can read stored connection/post/message history without calling Meta.
OAuth callback/repair, refresh, messaging, comments and publishing have real outbound
effects. Webhook ingress verifies a raw-body signature, queues recognized events and logs
the full unrecognized body; disabled intake must not retain that content-log path.
This is a code-based review, not current rendered or production-validation evidence.

## 3. Decided behavior

- Add one backend-owned availability service using `INSTAGRAM_ENABLED`, enabled only by
  the exact value `true`, default `false` in every environment. When enabled, require a
  valid nonfuture UTC `INSTAGRAM_ACTIVATED_AT` cutoff; missing/invalid/future values fail
  closed to unavailable with an actionable configuration log. Document both variables in
  the API environment example. The flag is deployment configuration, not an agency setting.
  The first flag exposes the whole otherwise-authorized Instagram bundle; demand/approval
  review must cover every exposed workflow. Selective feature rollout is outside this task.
- Expose a minimal public `GET /product-capabilities` response containing only the effective
  `instagram` availability boolean. Frontend shared reads use that response; no second
  independently configured browser flag. Loading/error defaults hide operational actions
  without blocking the independent agency/tour screens. Do not expose secrets, approval
  documents, tokens or internal configuration details in that response.
- Enforce availability at both agency entry points and the shared Instagram transport
  boundary, so direct service/worker invocation cannot bypass it. While unavailable,
  authenticated operational writes fail with coded 503 `instagram.feature.unavailable`
  before state/asset creation or outbound work. Keep the existing agency authorization and
  ownership chain authoritative. Gate OAuth authorization/exchange/subscription repair,
  publishing compose/update/retry/asset changes, comment refresh/reply/delete and manual
  DM send; internal erasure and authorized purely local cleanup remain available.
- A callback returning after disable consumes its state, performs no exchange or token
  connection and redirects to a localized unavailable result. Stored account/post/message
  history remains scoped and readable without refresh calls. Local credential disconnect
  remains owner-only and local; do not contact Meta to disable the product or delete history.
- Disabled publishing ticks do not claim/enqueue. The explicit publish-now dispatch path
  and every worker recheck availability before token access, domain claims or transport.
  Queued comment/message work that reaches a disabled worker is not ingested, sent or
  described as processed customer demand; finish it as deliberately unsupported intake,
  retaining already-persisted history and opaque replay claims. No content appears in logs.
- Prevent later catch-up publication. Reconcile existing never-attempted scheduled rows
  during disabled operation to existing `failed` with new typed reason `feature_disabled`.
  On enabled startup/dispatch and again at worker entry, exclude and quarantine plans whose
  immutable `created_at` precedes `INSTAGRAM_ACTIVATED_AT`, even if no process ran during
  the off period. Do not increment attempts or claim they were sent. An already-claimed
  or ambiguous attempt follows existing `interrupted`/check-Instagram recovery, never an
  invented unsent outcome. Published history is untouched.
- Keep the activation cutoff stable across ordinary restarts so current post-cutoff
  schedules retain their normal durability. Deliberate reactivation advances it after the
  founder's gate decision. A pre-cutoff historical row cannot be re-armed by the old retry
  endpoint; explain that a new compose is required. Ordinary retries of eligible post-cutoff
  rows retain their existing confirmation, single-attempt and unknown-outcome rules.
- Webhook challenge verification remains token-checked. For POST, verify the raw-body
  signature first: invalid/missing credentials still return 403. A valid delivery while
  disabled returns 200 without extracting, enqueueing, persisting or logging message/comment
  contents. Record at most a content-free disabled-delivery counter/log. Do not advertise
  loss-free capture or promise recovery of events received during disabled operation.
- Remove Instagram from launch setup completion and stop its connection SWR request when
  unavailable. Sidebar, mobile navigation, agency tabs and home cards agree. Direct planner,
  inbox and connection links show a localized unavailable explanation with a return to the
  working dashboard, without fetching operational Instagram data or offering dead actions.
- Rewrite directly affected `/for-agencies`, home/setup and feature copy around currently
  released tours and manual work. Label Instagram as a later capability requiring pilot
  demand and approval; do not promise an activation date. This task's unavailable state is
  complete without an interest form; `022-instagram-demand-signals.md` adds the real CTA.
- Enabling the configuration is a founder-controlled release action after both evidence
  gates, not an automatic consequence of interest counts or an OAuth token. All API/worker
  processes in one deployment must use the same availability/cutoff configuration; preserve
  the existing infrastructure and credential providers.

## 4. Scope

**In:**

- One capability service/read contract, config example, scoped operation/transport/worker
  guards, legacy schedule quarantine and localized UI/copy availability integration.
- Focused tests for off/on branches and direct/queued bypasses. No Meta API calls are
  required for verification; use existing mocks and isolated legacy-plan fixtures.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Feature-interest storage and platform follow-up | Task 022 owns the actual demand evidence |
| Manual lead or traveler-request implementation | Tasks 007/009/021 own those workflows |
| Meta submission, permission approval, app-mode changes | Founder-controlled activation track |
| Per-agency rollout tiers, experiment platform or per-post activation epochs | One deployment flag and timestamp bound this release |
| New messaging transport, AI, credentials or provider migration | Existing integrations are preserved for later activation |

## 5. Decisions and blockers

None — this brief is decision-complete. Adequate demand and Meta approval gate later
production activation, not implementation of the default-off launch boundary.

## 6. Verification bar

- With absent, false or malformed configuration, the public capability reads unavailable.
  With exact true plus valid past/current cutoff it reads available; absent/invalid/future
  cutoff remains unavailable. The off application boots without Instagram credentials.
- In the off state, independently call OAuth authorize/callback/repair, compose/publish-now/
  edit/retry/asset, comment refresh/reply/delete and DM send as an otherwise authorized user.
  Assert coded refusal and zero outbound transport, new tokens, assets, jobs or send claims.
  Foreign agency IDs still reveal no data; local disconnect/erasure and stored reads retain
  their normal scopes. Public tours, manual tour entry and landed manual leads keep working.
- Inject old queued publish/comment/message jobs and tick the dispatcher while off. No
  Instagram request or new inbound content is produced. An unsent scheduled plan becomes
  explicitly unavailable; an ambiguous old claim stays an unknown/interrupted outcome.
- Enable with a later cutoff after an off period with no running process: old plans cannot
  auto-dispatch, even at worker entry or through retry. A new eligible plan follows the
  existing mock-publish path. Restart with the same cutoff and verify its future schedule
  survives. Repeated reconciliation creates no duplicate notifications or claims.
- Signed disabled webhook returns 200 with no queue/content write; unsigned or invalid
  signature returns 403. Token-checked GET verification stays intact. Enabled webhook and
  worker idempotency still follow the existing contracts, tested with mocked transports.
- At 390px/fa and 1280px/en, register/open dashboard/manage tours without Instagram setup
  or calls. Confirm nav/tabs/direct links/landing describe the same availability, no feature
  failure blocks the dashboard, and focus/error/return states remain usable. Repeat enabled
  UI with mocks; no real publish, reply, delete, OAuth grant or customer send is authorized.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Capability/configuration or off/on processing contract differs | `docs/engine/e2-engagement-agent.md` production availability contract |
| Agency setup/feature navigation changes | `docs/engine/e4-agency-shell.md` agency setup and dashboard behavior |
| Released public claims change | `docs/engine/e7-public-site.md` B2B pitch and feature availability |
| Default-off release boundary is implemented | `docs/e2-state.md` current launch status |
| Scope or activation gates change | `docs/product/mvp.md` first launch / E4-12 |
