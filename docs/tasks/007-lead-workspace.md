# Task — Let agency staff capture and own leads from manual sources

**Written:** 2026-10-01 · **Product backlog:** E3-1 / E3-2 / E3-6 (`docs/product/mvp.md`)
**Depends on:** existing agency membership and authorization
**Revised:** 2026-10-30 — no-Instagram production launch.
**Source:** Founder direction and follow-up decisions, 2026-10-01; founder-approved
2026-10-30 launch revision; `docs/product/mvp.md` §2.

## 0. Working set

**Read:** both app guides; `apps/pwa/DESIGN_LANGUAGE.md` shared/dashboard contracts;
`docs/engine/e2-engagement-agent.md` §2026-10 agency lead-management learning phase,
Record and information capture / Responsibility and response evidence / Activity and follow-up.
**Do not read:** crawler internals, AI qualification proposals, billing or archived plans.

**Files and precedents.**

```text
apps/core-api/src/lead/                                      new owning domain
apps/core-api/src/agency/agency.permissions.ts               capability grants
apps/core-api/src/agency/agency.member.service.ts            accepted members and actor eligibility
apps/core-api/src/agency-inquiry/agency-inquiry.entity.ts     actor/time tracking precedent, not lead semantics
apps/core-api/src/agency-inquiry/agency-inquiry.service.ts    narrow mutation precedent
apps/core-api/src/engagement/engagement.data-removal.service.ts  verified removal precedent
apps/pwa/src/app/[locale]/dashboard/leads/                   new agency workspace
apps/pwa/src/app/[locale]/dashboard/inquiries/               mutation/feedback precedent, not its admin guard
apps/pwa/src/components/dashboard/                          navigation entry
```

**Task-specific invariants.**

- Capturing a lead is a staff decision, never a qualification or billing event.
- A manual source is not a connected `AgencyChannel`. The workspace must work without
  Instagram or an Instagram-availability request. A creator is not automatically the first
  responder; accepting a later public traveler request is not responding either.
- Ownership changes and successful mutations produce durable activity in the same
  transaction; failure/retry must not create misleading history.

## 1. Outcome

An agency employee can create a lead from any manually recorded source, keep the
information they choose, record a response they performed, see who is responsible, and
reassign the work to a colleague. No travel questionnaire or departmental setup is needed.

## 2. Evidence and reason

`engagement/conversation.entity.ts` is an Instagram participant thread, not an independent
follow-up matter. `message.entity.ts` does not track lead ownership. `agency-inquiry/`
contains requests to our platform, not agencies' customers; do not reuse that entity.
The founder explicitly chose staff selection/manual capture and left qualification open.
The 2026-10-30 launch revision makes this workspace a production capability in its own
right; direct Instagram access is deferred. Public traveler intake is the separate
`021-traveler-tour-requests.md` hand-off, not the existing platform-inquiry model.

## 3. Decided behavior

- Implement the engine's manual record contract: title required; contact information,
  source label, notes and staff-named text key/value entries optional. No default travel
  keys or outcome/quality labels. Additional entries have stable IDs; edits/renames remain
  associated with the same entry. Reuse existing labels only within the agency.
- Provide paginated list/search and detail at the engine's lead routes. Search title,
  contact display information and source; filter by source and responsibility (all/mine/
  unassigned/unavailable owner). Show identifying title, source, owner and last recorded
  activity; empty results offer manual capture. All new records are open; close/follow-up
  actions arrive in the later follow-up brief.
- Add `LEAD_WRITE` for existing owners and members. Use current agency and actor from
  the authenticated request. Any permitted member may manage/reassign the agency's leads;
  assignment does not restrict read access or establish a new role.
- A record begins unassigned unless the user explicitly assigns it. Recording "I
  responded" is an explicit staff-reported activity, with optional reported occurrence
  time and mandatory server recording time/actor; it may claim an unassigned record.
  It sends nothing. Explicit assignments/clears outrank later automatic claims.
- Only accepted members can be newly assigned. Preserve unavailable owners in history
  and expose them for reassignment. No automatic employee distribution or owner fallback.
- Persist creation, optional-information/note edits, response and assignment activities.
  Creation and command retries must be idempotent; serialize competing first claims so
  one owner wins without losing the other activity. Keep content on its owning records;
  the activity stream does not retain superseded contact/note/value snapshots. Capture
  the creation-time source label/method and field-edit ID/label/operation facts now, so
  later reports need no fictional backfill from current state.
- Keep the creation/activity boundary agency-scoped and idempotent so the later public
  request acceptance can call the same lead-creation command. This brief creates manual
  leads only; `021-traveler-tour-requests.md` owns its request record, acceptance transaction
  and unique linked lead. A submitted request, a click or acceptance is not an observed
  customer response, a qualification event or an implicit ownership claim.
- Include an internal lead-erasure service for an identity-verified removal request:
  erase readable lead/contact/note/field data, hide the lead from normal reads and retain
  only non-content evidence needed for replay handling. There is no new public deletion
  endpoint. Public-request removal is extended by `021-traveler-tour-requests.md`;
  the later `008-instagram-lead-capture.md` owns Instagram-linked removal.

## 4. Scope

**In:**

- Lead domain, migration, agency APIs, manual activity and assignment, localized workspace,
  navigation, field-level validation, erase primitive and durable handling evidence.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Instagram conversion and observed send authorship | `008-instagram-lead-capture.md` is deferred until Instagram activation |
| Public traveler form and request-to-lead acceptance | `021-traveler-tour-requests.md` owns the separate intake and unique acceptance seam |
| Next-action dates, closing/reopening, assignment notifications | Follow-up brief completes those workflows |
| Dashboards and analytics infrastructure | Report brief consumes these persisted activities |
| AI, qualification, required travel fields, billing, form builder, identity merging | Outside the learning contract |

## 5. Decisions and blockers

None — this brief is decision-complete.

## 6. Verification bar

- With Instagram production capability disabled and no connected account, an agency
  creates/edits a lead containing only a title;
  optional information and a manual source survive reload with no implied connector.
- Two accepted members can record/reassign work. Concurrent first-response claims assign
  once; retry creates no duplicate lead/activity; a later response cannot steal ownership.
  Creating a lead alone leaves it unassigned. An explicit clear remains authoritative.
- Rejected/pending/foreign-agency assignees are refused; removing an owner yields visible
  unavailable-owner work without rewriting history. Cross-agency reads and writes fail.
- Erasure removes readable data from detail/list/activity; stale mutation retries cannot
  restore an erased lead. A manual source note containing a phone is erased too.
- Render manual capture, optional information editing, ownership and filters at 390px/fa
  and 1280px/en with the relevant API requests checked. Target domain tests at first-claim
  concurrency, idempotency, authorization and erasure, rather than mirroring DTO fields.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Record/activity/ownership behavior differs from the contract | `docs/engine/e2-engagement-agent.md` §2026-10 learning phase |
| Manual lead capability becomes available | `docs/e2-state.md` Snapshot / What exists / E2-M4 |
| A scope boundary changes | `docs/product/mvp.md` §2 / E3 |
