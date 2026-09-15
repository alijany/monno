# Task — Read and answer customer DMs in the agency inbox

**Written:** 2026-09-07 · **Product backlog:** E2-1 / E2-4 (manual subset of M1/M2) (`docs/product/mvp.md`)
**Depends on:** 2026-09-07-instagram-connection-readiness.md; 2026-09-07-instagram-comment-workspace.md
**Source:** Founder approval, 2026-09-07: prepare the agency product for four Instagram permissions through real publishing, comment management and manual messaging; preserve a useful product path to later AI/leads.

## 0. Working set

**Read:** `apps/core-api/AGENTS.md`, `apps/pwa/AGENTS.md`, `apps/pwa/DESIGN_LANGUAGE.md` shared foundations and dashboard sections, `docs/engine/e2-engagement-agent.md` §2026-09 review increment, and `docs/e2-state.md` and the contract findings
**Do not read:** `docs/archive/`, crawler internals, billing, or the future AI pipeline.

**Files and precedents.**

```text
apps/core-api/src/engagement/  comment task's owning module; extend for conversations/messages
apps/core-api/src/instagram/instagram.controller.ts  add durable messaging event ingestion
apps/core-api/src/instagram/instagram.messaging.service.ts  add ordinary text-send transport
apps/core-api/src/libs/outbound/outbound.error.transport.ts  definitely-not-sent vs unknown
apps/pwa/src/app/[locale]/dashboard/inbox/  extend existing list/detail shell
apps/core-api/src/agency/agency.permissions.ts  reuse ENGAGEMENT_WRITE
```

**Task-specific invariants.**

- User-initiated messaging only; a comment/private reply alone does not open the ordinary DM response window.
- Only actual inbound user messages advance the response window; echoes, retries and server receipt time do not.
- Acceptance by Send API is “sent”, not delivered/read. No Human Agent tag in this increment.

## 1. Outcome

An agency sees incoming text conversations and replies manually from the same Inbox, with clear send state and a valid response window.

## 2. Evidence and reason

Non-comment webhook bodies are currently only logged. There is no durable conversation store or ordinary recipient.id send path. A real DM journey supplies an independent use case for manage_messages.

## 3. Decided behavior

Extend the inbox with “دایرکت‌ها” / “Direct messages” and make it the default tab; retain comments deep links. Conversation list shows customer identity, latest preview/time and Needs reply / Awaiting customer filters. Opening is not replying: Needs reply remains until a successful operator response; a newer inbound reopens it. No separate per-user unread system in this slice.
Persist one conversation per connected account + Instagram-scoped participant, messages keyed by account + platform message ID, direction, source timestamp and outgoing operator identity/attempt state. Inbound ingestion must durably enqueue or persist before acknowledging success. Preserve out-of-order events and reconcile send responses/echoes without duplicates. Unknown event kinds do not expose raw message payloads in logs. Unsupported attachments appear as an explicit non-text message placeholder with time, not an empty successful conversation; text sending remains the only composer capability.
Use existing claim/error principles for ordinary sends: a client request key maps repeated submissions to the same attempt; disable duplicate submission in UI; no automatic resend after an ambiguous network response. A confirmed no-send may offer a deliberate retry. Recheck account, membership and response-window eligibility at execution time. Expiry uses latest real inbound message timestamp and the officially confirmed 24h boundary; late/out-of-order/duplicate events cannot extend it incorrectly. Show expiry in human terms with a precise tooltip/time; disable sending with a reason after expiry, disconnected account or suspension. Human Agent remains out.
Receive only supported events since connection/ingestion became active; explain that old history may be missing. Load older locally stored messages with pagination, not a promised historic Instagram backfill. Use a short bounded SWR refresh while visible and refresh on focus; no new realtime infrastructure. Append arrivals without stealing focus, overwriting drafts or forcing scroll when reading older messages.
Link comment-origin conversations to an existing comment/media/tour only using confirmed account-scoped participant/message identifiers; never match usernames or ask AI to guess. Missing origin is allowed. Display a compact source post/tour link when known. This is the seam for future drafts and leads; no AI card or qualification fields yet. Extend the comment task's privacy/deletion integration to conversation/message data.

### Contract findings applied (2026-09-15)

Use M2 for recipient.id text sends and M1 for the distinct private-reply eligibility. The response carries recipient_id and message_id. W3 contains Facebook Login prerequisites, so its messaging[].message.is_echo example must not be treated as verified Instagram Login v21.0 evidence. For the proven ordinary text/API-echo path, messages alone delivered the matching is_echo event; do not add message_echoes. Treat unproven self-test variants as ineligible to open the response window. Unknown, future, deletion, echo and self-test timestamps must never open the ordinary response window; never substitute receipt time. Add signed fixtures from the selected variant/version before clearing this gate.

## 4. Scope

**In:**

- Durable message ingestion, conversation/message entities and agency APIs, ordinary text send and response-window guard.
- Direct messages tab and source-context link; per-conversation in-memory drafts keyed by agency/account, cleared on logout or agency change.

**Out:**

| Deferred | Why it stays out |
|---|---|
| AI suggestions, qualification, CRM statuses, assignment | Manual inbox must be useful first |
| Human Agent, attachments sending, read receipts, historic backfill | Separate API/UX contracts |
| Telegram or abstract multichannel transport | Instagram is the only implemented channel |

## 5. Decisions and blockers

Depends on connection and comment workspace. R3 ordinary incoming text and API-generated echo were live-verified on v21.0 on 2026-09-15; use the two redacted fixtures linked in the engine findings. R4 remains an operational gate for live customer rollout; standard text-send behavior is established in M2.

## 6. Verification bar

- Real test-user DM appears once after reload; operator reply appears once in native Instagram and the panel. Live send needs explicit test authorization.
- Focused tests: replay/echo/concurrent click, late inbound, exact window boundary, revoked access, suspension, cross-agency IDs, ambiguous timeout and confirmed no-send.
- A private reply without subsequent customer DM cannot enable ordinary sending.
- Playwright fa/en 390px/1280px covers list/detail/back, long messages, unsupported attachment, expired composer, failed/unknown send and arrivals while reading history; API validation separately.
- Source context is present only for verified links; no customer data or draft survives an agency switch in the rendered UI/cache. App-scoped lint and targeted behavior tests.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | `docs/engine/e2-engagement-agent.md`, review increment and owning connector/inbox section |
| Milestone or actual external blocker | `docs/e2-state.md`, Snapshot / Milestones / Next work |
| Changed approved scope | `docs/product/mvp.md` §2 / E2; implementation alone does not expand scope |
