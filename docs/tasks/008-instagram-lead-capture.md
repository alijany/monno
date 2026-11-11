# Task — Capture independent leads from Instagram and attribute human responses

**Written:** 2026-10-01 · **Product backlog:** E3-1 / E3-6 (`docs/product/mvp.md`)
**Revised:** 2026-10-30 — deferred until direct Instagram activation.
**Depends on:** the implemented lead workspace (`apps/core-api/src/lead/`; engine §Manual lead workspace implementation) and the later Instagram activation decision
(feature demand, Meta approval and production availability)
**Source:** Founder decisions, 2026-10-01: staff convert conversations, multiple leads per
conversation are allowed, and first responders own the work with reassignment. The
2026-10-30 revision launches manual/public-request leads first and preserves this later slice.

## 0. Working set

**Read:** both app guides; PWA shared/dashboard design contracts; engine §2026-10 learning
phase, Record and information capture / Responsibility and response evidence; engine
§Manual DM inbox implementation; landed lead workspace APIs and activity service.
**Do not read:** the future agent/resolver/qualification pipeline, other-channel API docs,
crawler internals or billing.

**Files and precedents.**

```text
apps/core-api/src/engagement/engagement-message.controller.ts  authenticated send entry
apps/core-api/src/engagement/engagement-message.service.ts     sendMessage / ingestWebhook
apps/core-api/src/engagement/message.entity.ts                request and platform-message idempotency
apps/core-api/src/engagement/conversation.entity.ts           account/participant identity and source
apps/core-api/src/engagement/dtos/engagement-message.dto.ts    existing inbox contracts
apps/core-api/src/engagement/engagement.data-removal.service.ts  participant removal
apps/core-api/src/lead/                                      landed independent lead/activity contract
apps/pwa/src/app/[locale]/dashboard/inbox/page.tsx            DirectMessagesTab / ConversationPanel
apps/pwa/src/app/[locale]/dashboard/inbox/inbox.api.ts        inbox query and send path
apps/pwa/src/app/[locale]/dashboard/leads/                   source context and return-to-inbox link
```

**Task-specific invariants.**

- This later connector extension cannot become a dependency of manual creation, public
  request acceptance, lead follow-up, reports or lead tour reference.
- Conversion is deliberate; no new-lead side effect from webhook ingestion or automated
  keyword replies. A person/thread is not a unique lead key.
- Authenticated send actor, response evidence and lead attribution are distinct facts.
  Unknown/native/legacy authorship must never be attributed to the current viewer.
- A response belongs to at most one lead; the existing request/platform-message claims
  remain authoritative for send deduplication.

## 1. Outcome

An employee can turn a chosen customer exchange into a lead, later create a separate
matter from the same thread, and respond through the existing inbox with a visible lead
context. Confirmed human response evidence assigns responsibility without stealing it
from a colleague or manual assignment.

## 2. Evidence and reason

`EngagementMessageController.send` currently passes agency, conversation, text and request
key but no staff actor. `MessageEntity` cannot establish which employee answered. The
conversation unique key is account/participant, so placing the lead fields directly there
would collapse repeat enquiries into one matter. Existing inbox sends already distinguish
pending/sent/failed/unknown outcomes and protect retries.

## 3. Decided behavior

- Honor the landed production Instagram availability gate across UI and API. Feature
  demand and independently confirmed Meta approval must be recorded before production
  activation; a verified token or successful historical test is not activation approval.
  Keep the manual/public-request lead paths available when this capability is disabled.
- Add "Create lead" to a DM conversation, with source-message preview/selection, title
  and the existing optional-information controls. Suggest the latest inbound message;
  require an actual customer message from this same agency/account/thread as the anchor.
  Do not require phone, travel facts or a media/tour link. Unsupported content may anchor
  a lead with its existing placeholder; do not pretend its contents were understood.
- Show existing linked leads before creation so a staff member can open one or deliberately
  start a new matter. Preserve source IDs rather than copying message text into permanent
  lead snapshots. No unique participant/conversation constraint on leads. Use a creation
  request key to collapse repeated submits without blocking intentional new matters.
- The existing `ConversationEntity.sourceMedia` is thread-origin context, not evidence
  about every later matter. Label it as conversation context and do not automatically
  copy its post/tour attribution to new leads. Matter-specific media/tour remains unknown
  unless supported by that matter's own evidence.
- Capture `CurrentUser` on new send intents. Preserve the original actor and optional lead
  association through retries; a request key cannot change actor or lead. Enrich/merge a
  matching confirmed echo and send response into one message with actor/context intact,
  including echo-before-send-response ordering. No duplicate history or second send.
  Correlate only with proven platform/request identity, never matching text/time. If a
  platform result cannot be correlated, preserve the existing unknown-send outcome.
- Carry a selected lead from its detail into the inbox. With multiple linked leads, show
  the explicit lead selector and a no-lead choice; never assign all of them from one send.
  Validate that the optional lead belongs to the same agency/conversation and is open and
  not erased. Preserve the existing unlinked sending path.
- Confirmed successful attributable human sends append one observed response activity and
  use the landed atomic ownership claim. Failed, pending and unknown outcomes do not.
  Account automation or an echo without a known panel actor cannot make this claim.
  A post-send activity/ownership persistence failure must never cause another outward
  send or turn confirmed delivery into a retryable transport failure; reconcile domain
  effects idempotently against the persisted message evidence.
- For capture after a response, offer optional selection of a prior confirmed response
  from the same thread, after the selected inbound anchor, with a known actor and no
  conflicting lead attribution. Staff explicitly confirm it belongs to this matter.
  Preserve original response time and record the later association time. Unknown actor
  remains unassigned; manual assignment is available. A departed employee is historical
  evidence, not an eligible new assignee.
- Participant erasure covers every linked matter and its readable data/activities; retain
  only required opaque replay/source claims. Hide erased sources/leads, refuse conversion
  from erased evidence and prevent delayed echoes or stale retries from restoring content.

## 4. Scope

**In:**

- Lead source association, optional send context, staff authorship, reply/echo reconciliation,
  agency UI conversion and navigation, ownership integration and linked removal.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Comment-to-lead conversion or automatic qualification | DM selection is the initial connected capture path |
| WhatsApp/email/phone connectors | Sources outside Instagram are manually recorded |
| Cross-channel person merging or automatic matter classification | Staff explicitly choose the lead |
| New send permissions or native-message history backfill | Existing connector and policy remain the boundary |

## 5. Decisions and blockers

The manual lead workspace must land. Feature-demand evidence, independently confirmed
Meta approval and an explicit production availability decision gate this later activation.
Product behavior is decided; this task is not part of the first production launch. Local
verification uses isolated enabled-mode fixtures and does not require a real send; native
receipt evidence remains the separate authorized Instagram review track.

## 6. Verification bar

- With production Instagram capability disabled, conversion/send entries remain unavailable
  and direct calls cannot invoke Graph or bypass the gate. Manual/public-request lead
  handling remains usable. Exercise subsequent connected behavior with an isolated enabled
  fixture and mocked transport; never enable production just to run these checks.
- One thread creates two separate leads with distinct anchors; a double-click/retry creates
  only one for the same request. Native source IDs and absent media/tour evidence survive.
  The second lead does not inherit the thread's original post/tour as an asserted source.
- A first confirmed panel response claims only the selected lead. Failure/unknown/pending,
  an automated reply and an actorless echo do not. Reassignment remains authoritative.
- A send without lead context works as before. Foreign-thread/agency/erased lead IDs fail;
  changing actor/context on an existing request key fails without another outward send.
- Exercise echo-before-response, response-before-echo, duplicate echo, competing responses
  and delayed events against the existing messaging service tests with a mocked transport.
  Each yields one confirmed message/activity, original actor and no false assignment.
- A historical selection preserves its actual response timestamp and later association
  timestamp; no evidence produces explicit unknowns rather than manufactured speed/ownership.
- Participant removal clears both leads' content and cannot be undone by replay.
- Render conversion, multiple-lead selection, return navigation and reply-window failure
  at 390px/fa and 1280px/en; inspect relevant APIs separately. No new channel send or
  manual source log may bypass the existing DM eligibility checks.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Send actor/source association or removal contract changes | Engine §2026-10 learning phase and Manual DM inbox implementation |
| Connected lead capture becomes available | `docs/e2-state.md` E2-M4 / What exists |
| Supported capture channels change | `docs/product/mvp.md` §2 / E3-1 |
