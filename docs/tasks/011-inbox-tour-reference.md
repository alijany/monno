# Task — Consult the existing tour reference while reading an Instagram conversation

**Written:** 2026-10-01 · **Product backlog:** E2-11 (`docs/product/mvp.md`)
**Revised:** 2026-10-30 — inbox integration follows the manual lead reference and is deferred.
**Depends on:** the implemented lead tour reference and scoped `GET /tours/me[/:id]` (engine §Lead reference implementation), `008-instagram-lead-capture.md` and the later
Instagram activation decision (feature demand, Meta approval and production availability)
**Source:** Founder answers, 2026-10-01: viewing-only reference in inbox and lead detail;
approved 2026-10-30 revision launches manual lead work before direct Instagram access.

## 0. Working set

**Read:** both app guides; PWA shared/dashboard design contracts;
`docs/engine/e2-engagement-agent.md` §2026-10 manual tour reference and Manual DM inbox
implementation; the landed reference from task 012 and inbox lead/draft contract from 008.
**Do not read:** future AI qualification, billing, crawler internals or planner selection.
No new external platform API capability is introduced by reading tour facts.

**Files and precedents.**

```text
apps/pwa/src/app/[locale]/dashboard/leads/                  landed tour reference and parent-state adapter
apps/pwa/src/app/[locale]/dashboard/inbox/page.tsx          DirectMessagesTab / ConversationPanel
apps/pwa/src/app/[locale]/dashboard/inbox/inbox.api.ts      existing query/send boundaries
apps/pwa/src/components/                                   extraction only when reference gains this actual consumer
apps/pwa/src/libs/                                         shared reads/types if already extracted for another consumer
apps/core-api/src/tour/tour.me.controller.ts                landed list/detail API from task 012
apps/core-api/src/engagement/engagement-message.service.ts  toConversationResponse
apps/core-api/src/engagement/dtos/engagement-message.dto.ts  bounded source context
apps/core-api/src/publishing/published-media.entity.ts      optional existing source-tour relation
apps/pwa/src/messages/fa.json                              inbox entry/reference wording
apps/pwa/src/messages/en.json                              matching English keys
```

**Task-specific invariants.**

- Reading remains independent of lead existence, tour-write capability and reply-window
  eligibility, within an activated Instagram workspace. Existing send guards stay intact.
- Conversation origin is thread context, not proof of each lead's interest or acquisition.
  Merely viewing cannot create a new source relationship or response/ownership activity.
- The no-Instagram production launch remains usable with this entire entry unavailable.

## 1. Outcome

After direct Instagram capability is deliberately activated, an employee can inspect the
agency's tour/option facts while reading a DM and return to the same unfinished reply.
The facts and recovery behavior match the existing lead reference, without a second catalogue.

## 2. Evidence and reason

The previous plan created the tour reference in the inbox first. The 2026-10-30 revision
supersedes that order: task 012 supplies a complete lead-context reference and scoped tour
API without Instagram. At this task's start, inspect those landed contracts instead of
rebuilding reference or assuming the old inbox-only layout is still current.

## 3. Decided behavior

- Add "Tour information" to the selected DM when the production Instagram capability is
  enabled. Extract the genuinely reused reference UI/API/types/formatting into existing
  app shared locations if task 013 or another actual consumer has not already done so.
  Both lead detail and inbox use the same reference; parents own their drafts/navigation.
- On desktop, temporarily replace the conversation-list pane with reference while keeping
  the selected thread visible. On narrow screens use the same accessible sheet/return
  pattern as lead detail. Preserve reply text, request key, selected lead, loaded history,
  list/filter/scroll and focus. Back/close restores the prior context without submitting.
- Retain task 012's paginated agency search, option-specific facts/units, explicit unknowns,
  freshness/error states and no-mutation boundaries. An expired DM still allows reference
  reading while ordinary send remains disabled. Tour management stays outside the pane.
- Extend conversation source projection with optional `tourId` only when the stored media
  and tour belong to the acting agency/account. Label the shortcut "Tour from the source
  post", recheck through the scoped detail API and keep it distinct from selected-lead
  evidence. Missing/unlinked/inaccessible context has a recoverable search path; do not
  infer, backfill or update a lead's source relation.
- Clear transient reference on agency/conversation change or logout. Activation disabled
  means no entry or automatic reference request from the unavailable inbox; do not re-enable
  connection/send routes or remove any production gate as part of this integration.

## 4. Scope

**In:**

- Activated inbox entry, safe existing-source projection, extraction/reuse of landed
  reference code and preservation of conversation and lead-detail parent state.

**Out:**

| Deferred | Why it stays out |
|---|---|
| New tour projection/detail API or a second reference catalogue | Task 012 already owns the complete contract |
| Copy/insert/share, response preparation, templates or AI | Founder selected viewing only |
| Saved selections/shortlists, quotes, booking or new lead attribution | Inspection is temporary |
| New Instagram permissions/transports or production activation itself | Demand evidence and Meta approval precede this later integration |
| Broad inbox/My tours/lead-detail redesign | Only integration and directly affected responsive layout belong here |

## 5. Decisions and blockers

The lead reference (task 012) has landed; task 008 must land. This work belongs to later Instagram activation after adequate
feature-demand evidence, independently confirmed Meta approval and an explicit production
availability decision. It is not a prerequisite for the no-Instagram launch; task 012's
lead reference must stay available while the inbox remains disabled.

## 6. Verification bar

- In isolated activated-mode fixtures, inbox and lead detail expose the same owned tour
  facts and option units. Existing source context opens only its scoped record; free-form/
  unlinked sources use search and browsing cannot write attribution.
- At 390px/fa and 1280px/en, open/search/detail/back/close preserves reply, selected lead,
  history, request key, filters and scroll. Use pending/expired send fixtures without a
  second send; keyboard focus and narrow-sheet return remain reachable.
- Switching agency/thread clears transient reference. Foreign/deleted tour recovery
  preserves legitimate parent work and cannot leak through shared cache.
- With production Instagram availability disabled, lead reference still works and inbox
  reference cannot trigger connection/Graph requests or unblock an unavailable route.
- Repeat lead-detail unsaved-work preservation after shared extraction. Check scoped API
  responses separately; use mocked transport, with no real customer send.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Shared-reference or source-context behavior differs | Engine §2026-10 manual tour reference |
| Activated inbox reference becomes available | `docs/e2-state.md` E2-11 / What exists; preserve manual-launch independence |
| Read-only scope expands | `docs/product/mvp.md` E2-11 / Manual tour reference |
