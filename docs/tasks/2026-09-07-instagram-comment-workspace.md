# Task — Manage post comments in the agency inbox

**Written:** 2026-09-07 · **Product backlog:** E2-1 / E2-M5.1 (`docs/product/mvp.md`)
**Depends on:** `docs/engine/e2-engagement-agent.md` §Meta contract findings — checked 2026-09-15; 2026-09-07-instagram-connection-readiness.md
**Source:** Founder approval, 2026-09-07: prepare the agency product for four Instagram permissions through real publishing, comment management and manual messaging; preserve a useful product path to later AI/leads.

## 0. Working set

**Read:** `apps/core-api/AGENTS.md`, `apps/pwa/AGENTS.md`, `apps/pwa/DESIGN_LANGUAGE.md` shared foundations and dashboard sections, `docs/engine/e2-engagement-agent.md` §2026-09 review increment, and `docs/e2-state.md`
**Do not read:** `docs/archive/`, crawler internals, billing, or the future AI pipeline.

**Files and precedents.**

```text
apps/core-api/src/instagram/instagram.controller.ts  signed comment parsing
apps/core-api/src/publishing/comment-auto-reply.service.ts  keyword matching and claim
apps/core-api/src/publishing/comment-auto-reply.processor.ts  current private send
apps/core-api/src/publishing/comment-auto-reply.entity.ts  preserve unique comment claim
apps/core-api/src/publishing/published-media.entity.ts  media → optional tour relation
apps/pwa/src/app/[locale]/dashboard/planner/planner.component.post-modal.tsx  post entry point
apps/pwa/src/components/dashboard/dashboard.constants.route-groups.tsx  navigation
apps/core-api/src/agency/agency.permissions.ts  capability grants
apps/pwa/src/app/[locale]/dashboard/inbox/  new domain, comment workspace
```

**Task-specific invariants.**

- Comment text is currently not stored. Persisting it for agency comment management is an explicit change to the old §8.2 no-text-storage decision.
- The auto-reply unique claim remains the only authority for one private-send attempt per comment.
- Public replies and private replies are distinct actions; neither means the customer replied.

## 1. Outcome

An agency opens a published post, reads its comments, replies publicly or deletes a selected comment, and sees whether its configured private reply was sent.

## 2. Evidence and reason

Only matching comments produce an automation claim today; there is no comment list or public reply/delete UI. The claim does not store the sent message text despite some prose suggesting it does.

## 3. Decided behavior

Create `/dashboard/inbox?tab=comments` labelled “صندوق پیام” / “Inbox”. Initially expose only the built Comments tab; the manual-inbox task adds Direct messages. Put Inbox in the agency sidebar and replace Profile in the agency five-slot mobile bar; Profile stays reachable in the drawer/account menu. Preserve the other four destinations.
Desktop uses list/detail; mobile opens one detail view with a clear back action preserving selected post, filters and scroll. Start with posts published by our planner: a post selector, paginated comments, sender, timestamp and post thumbnail/caption/permalink. Planner post detail links directly to this post's comments. Explain this coverage in empty-state copy; do not imply all historic Instagram content is synced.
New owning `engagement/` module stores account-scoped comment records keyed by Instagram IDs, parent/reply relation, media ID and optional existing PublishedMedia link. The Instagram module remains transport-only. Explicit refresh loads supported comment pages for the selected owned post; webhook and read-back upserts converge without duplicating or losing comments. Unknown media must never be assigned to another agency; ignore outside supported planner coverage in this slice.
Show All / Needs reply filters. Needs reply means no recorded public business reply and not deleted; a private automation result is a separate badge and does not close it. Reply composer states “پاسخ عمومی زیر پست” and preserves draft on failure. Store outgoing intent and external result so double-click/network ambiguity cannot cause a silent repeat. Delete uses ConfirmModal naming the comment; do not claim undo. Meta refusal leaves content visible with error; confirmed deletion leaves a minimal tombstone and clears comment text. No text-edit button: the endpoint reference documents hide/unhide as update; adding that action requires a separate scope decision.
Display automation outcome beside the triggering comment: pending, sent, failed or outcome unknown; snapshot the actual outgoing text for new attempts only and retain returned message/recipient IDs when supplied. Do not fabricate old message bodies. Preserve normalization, disclosure, limits and current unique claim. Native echoes must reconcile with our public reply rows.
Add `ENGAGEMENT_WRITE` for owner/member; reads follow existing agency access and suspended agencies remain read-only. The product currently publishes email-based deletion instructions; a public callback is not part of this task. Provide an internal engagement-data removal service callable from the existing operational handling path (or a documented operator procedure if no handler exists), scoped by agency/account and verified participant ID. Remove new comment text, outgoing snapshots and participant identifiers for an accepted deletion request; retain only the minimum account/comment-ID claim needed to prevent a replay from sending again. Document that tombstone purpose accurately and test its behavior. Larger agency/tour/account erasure remains the existing operational commitment; do not build a new deletion portal. The founder confirmed no deletion-operation plan exists yet; name an operator and test the procedure before live customer rollout (R4).
Future AI/lead work consumes stable account/media/author IDs and optional tour relation; no reserved empty panels or future controls.

### Contract findings applied (2026-09-15)

Follow C1–C3 and M1 in the recorded findings: GET media/comments, GET comment/replies, POST comment/replies with message, DELETE comment; read author/media/timestamp via the comment node. No text-edit API was established; hide/unhide is the documented update and remains out of this approved first slice. Before private sending, use verified comment creation timestamp from the comment read/stored evidence: entry.time and Date.now() are not valid substitutes. Resolve time before acquiring the send claim; a failed read does not consume an attempt. Preserve both recipient_id and message_id from successful private replies. Treat any envelope/version mismatch as R3, not a reason to accept arbitrary Facebook Login payloads. R4 requires a named deletion operator before live customer data rollout.

## 4. Scope

**In:**

- Engagement comment persistence/API, supported list/reply/delete transports, signed ingestion integration, inbox shell/navigation and planner deep link.
- Automation result visibility and new-attempt snapshot/IDs.
- fa/en inbox namespace and data-use/deletion consistency for added records.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Historical media import, search across all Instagram posts | Planner-owned post coverage is the agreed first slice |
| Comment edit, hide/unhide, manual private-send button | Edit unresolved; other actions not needed for this increment |
| AI, lead qualification, assignment, notifications | Future product work |

## 5. Decisions and blockers

Depends on connection readiness. R3 is resolved for this slice: a uniquely labelled
comment was matched by comment/media ID after the signed webhook receiver normalized and
enqueued it. The app-level webhook field is v25.0; reply/list/delete and private-reply
request/response shapes were verified separately through Graph v21.0 on 2026-09-15
against an account-owned native test photo. This does not prove the planner UI. Text
editing is omitted; R5 is a submission wording gate rather than authority to add
hide/unhide. R4 gates live customer rollout, not fixture-based construction.

## 6. Verification bar

- Signed replay, concurrent refresh and business echo produce one comment/reply each; tampered signature rejected.
- Two-agency API tests reject cross-account read/reply/delete; member can reply; suspended agency cannot mutate.
- Keyword match sends at most one private reply; UI distinguishes this from a public reply and from an unknown send result.
- Pagination, nonmatching comments, deleted comments, long fa/en text, no connection, empty post, filtered empty and API error have useful rendered states.
- Playwright 390px/1280px fa/en: planner → comments → public reply → confirmed deletion; back preserves context and drafts survive failure. Independently validate APIs and focused idempotency/ownership tests; app lints.
- Live native-Instagram reply/delete/private-reply proof requires a designated test comment and explicit outbound authorization; fixtures alone do not prove Meta acceptance.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | `docs/engine/e2-engagement-agent.md`, review increment and owning connector/inbox section |
| Milestone or actual external blocker | `docs/e2-state.md`, Snapshot / Milestones / Next work |
| Changed approved scope | `docs/product/mvp.md` §2 / E2; implementation alone does not expand scope |
