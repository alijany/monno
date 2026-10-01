# Task — Consult the same tour facts from any lead's detail

**Written:** 2026-10-01 · **Product backlog:** E2-11 (`docs/product/mvp.md`)
**Depends on:** `2026-10-01-inbox-tour-reference.md` and the lead detail from
`2026-10-01-lead-follow-up.md` with its workspace/capture prerequisites
**Source:** Founder follow-up answers, 2026-10-01: read-only access in both inbox and lead
detail, usable for any channel; no response preparation; schedule after current lead work.

## 0. Working set

**Read:** PWA app guide and shared/dashboard design contracts;
`docs/engine/e2-engagement-agent.md` §2026-10 manual tour reference; the landed reference
and lead-detail contracts. Read the backend app guide only if backend adjustments are needed.
**Do not read:** future AI qualification, crawler internals, billing or other-channel APIs.

**Files and precedents.**

```text
apps/pwa/src/app/[locale]/dashboard/inbox/      landed tour reference and its parent-state adapter
apps/pwa/src/app/[locale]/dashboard/leads/      landed detail, unsaved fields and next-action forms
apps/pwa/src/components/                       shared UI only after this second actual consumer
apps/pwa/src/libs/                             shared read API/types/formatting after reuse
apps/core-api/src/tour/tour.me.controller.ts    landed scoped list/detail API
apps/pwa/src/messages/fa.json                  reference and lead-entry labels
apps/pwa/src/messages/en.json                  matching English keys
```

**Task-specific invariants.**

- A manual lead needs no Instagram connection. Browsing a tour is not a response,
  lead-source link, shortlist, ownership claim or follow-up completion.
- Existing matter-specific source evidence and the conversation's origin are different;
  the reference must not convert one into the other.
- Opening reference must not submit or reset unfinished lead edits.

## 1. Outcome

An employee handling a phone, manually recorded or Instagram enquiry can inspect the
agency's tour facts from that lead's detail, then resume their notes or follow-up. The
information and unknown-state behavior match the inbox, without a second catalogue.

## 2. Evidence and reason

The founder explicitly needs both contexts and selected viewing only over text preparation
or saved tours. The approved lead workspace works without Instagram, and its notes,
optional fields and follow-up are separate from the inbox composer. At brief authoring
time the lead detail is not implemented, so its layout has not been visually audited;
use the landed prerequisite rather than inventing a second lead surface now.

## 3. Decided behavior

- Add one "Tour information" entry on `/dashboard/leads/[id]`. It opens the same
  searchable reference in place for manual and connected leads, including closed leads,
  expired messaging windows and accounts without Instagram. Keep existing contact,
  ownership and next-action information visible alongside it when space permits.
- Extract only the now-reused reference UI/API/types/formatters into app shared locations.
  Both inbox and lead detail consume it; their drafts, current record and return behavior
  stay in their owning domain. Do not create a general workspace framework or import
  inbox-private components into the lead domain.
- Preserve unsaved notes, optional fields and follow-up edits through reference navigation
  and dismissal; closing restores focus. Use the same narrow-screen sheet and fact rules
  as the landed inbox reference. Changing lead or agency clears transient tour state;
  reopening is not a persisted tour selection.
- If the landed lead supplies verified matter-specific tour evidence, expose its scoped
  detail shortcut with that label. A thread-origin shortcut must say it is thread context;
  neither is manufactured from a lead title, field value, contact or recent viewed tour.
  Otherwise open ordinary search. Do not add a tour relation or an evidence resolver.
- All reference requests are reads. Do not append lead activity, change responsibility,
  complete a next action, prepare text or imply an external-channel message was sent.
  Existing lead-to-inbox navigation and actual sending remain owned by the capture brief.
- Retain inaccessible/deleted-tour recovery and scoped cache isolation in both consumers.
  No lead schema or history migration is required by this integration.

## 4. Scope

**In:**

- Lead-detail entry, extraction of genuinely reused reference code, preservation of
  unfinished lead work and a regression check of the existing inbox entry.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Saved tour lists/associations, offer status or quote snapshots | Founder selected temporary viewing only |
| Reply preparation, copy/share, AI and new channel connectors | The employee handles communication |
| Viewing metrics, lead scoring and information-completeness rules | Outside the agreed learning contract |
| Lead-detail redesign or tour management | Existing prerequisites own those workflows |

## 5. Decisions and blockers

Product choices are resolved. The inbox-reference and lead-detail prerequisites must land.
No decision about new channels, qualification, AI or Meta permissions is needed.

## 6. Verification bar

- A manual lead with no Instagram account and an Instagram-linked lead expose the same
  agency inventory and option facts. Closed/expired contexts still permit reading.
- Type an unsaved note, edit an optional field and start a next-action edit; open/search/
  inspect/close the reference. Each value and the parent position survive without a
  mutation. Keyboard focus returns; switching the lead/agency clears reference context.
- Inspect source-specific, thread-origin and unlinked cases: labels preserve provenance,
  and viewing an unrelated tour changes no lead/source/owner/activity or follow-up state.
- Foreign/deleted tours do not leak through shared cache or stale shortcuts; loss of
  access has a recoverable state and preserves legitimate unfinished parent work.
- Render lead detail at 390px/fa and 1280px/en, check the scoped tour API separately,
  and repeat inbox open/close/draft preservation after the shared extraction. No automatic
  or test customer sends are required.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Shared-reference or lead-context behavior differs | Engine §2026-10 manual tour reference |
| Both reference entry points become available | `docs/e2-state.md` E2-11 / What exists |
| Read-only scope expands | `docs/product/mvp.md` E2-11 / Manual tour reference |
