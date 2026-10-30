# Task — Consult tour and hotel-option facts from a lead's detail

**Written:** 2026-10-01 · **Product backlog:** E2-11 (`docs/product/mvp.md`)
**Revised:** 2026-10-30 — lead detail is the first tour-reference consumer for launch.
**Depends on:** `009-lead-follow-up.md` and its manual lead workspace prerequisite
**Source:** Founder answers, 2026-10-01: viewing-only tour facts without response
preparation; approved 2026-10-30 launch revision prioritizes the manual agency workspace.

## 0. Working set

**Read:** both app guides; PWA shared/dashboard design contracts;
`docs/engine/e2-engagement-agent.md` §2026-10 manual tour reference; the landed lead
workspace/detail/draft contracts from tasks 007 and 009.
**Do not read:** future AI qualification, crawler internals, billing, Meta review references
or Instagram inbox/send internals. This reference has no connected-channel prerequisite.

**Files and precedents.**

```text
apps/core-api/src/tour/tour.me.controller.ts              scoped list and present helper
apps/core-api/src/tour/tour.service.ts                    listForAgency / getOwnOrThrow
apps/core-api/src/tour/dtos/my-tour.dto.ts                MyTour / MyTourVariant / toMyTour
apps/core-api/src/tour/tour.entity.ts                     services and source-observation time
apps/core-api/src/tour/tour-variant.entity.ts             option flight, price basis and capacity
apps/pwa/src/app/[locale]/dashboard/leads/                landed detail, unsaved fields and next-action forms
apps/pwa/src/app/[locale]/dashboard/my-tours/             search/unknown-fact precedents, not importable private UI
apps/pwa/src/libs/format/format.tour.ts                   existing price/unknown formatting
apps/pwa/src/ui/molecules/modal/                         actual shared modal/sheet implementation
apps/pwa/src/messages/fa.json                            lead entry and reference wording
apps/pwa/src/messages/en.json                            matching English keys
```

**Task-specific invariants.**

- A manual lead needs no Instagram account. Inspecting a tour is not a response, source
  association, shortlist, ownership claim, follow-up completion or proof of sale.
- Hotel/room prices, bases and capacities belong to their own option. A headline minimum
  is not the price of whichever hotel the employee opens.
- Opening/closing reference must not submit or reset unfinished lead edits.

## 1. Outcome

An employee handling a manually entered enquiry can find the agency's tour, inspect dates,
hotel/room options, price units, capacity, services and source evidence from lead detail,
then return to the same unfinished notes or follow-up. The complete path works with the
Instagram production capability disabled and no connected account.

## 2. Evidence and reason

At review time, the agency's separate My tours page exposed management controls and
explicit missing-price/capacity states. `TourMeController` has an agency-scoped list but
no GET by ID. `toMyTour` omits stored services/source-observation time, while option
projection omits flight type and price basis. At brief revision the lead detail is still
not implemented, so its final layout has not been visually audited; inspect the landed
manual workspace rather than inventing another lead surface.

The 2026-10-30 launch decision supersedes the previous inbox-first dependency. The
reference and its scoped API are completed here; `011-inbox-tour-reference.md` later
reuses them after Instagram activation. This does not make viewing a persisted selection.

## 3. Decided behavior

- Add one "Tour information" entry on `/dashboard/leads/[id]`, including closed leads.
  Open search/detail in place. Keep contact, owner and next-action context visible beside
  reference at desktop widths that support two useful panes; on narrow screens use the
  shared accessible modal/sheet with an explicit return. Parent state stays mounted.
- Extend `MyTour` with optional stored services/source-observation time, and options with
  their own flight type/price basis. Add `GET /tours/me/:id` returning `{ tour: MyTour }`
  through `getOwnOrThrow`, using agency read. Keep list/detail projection consistent.
  Existing persisted fields require no new tour entity schema or write endpoint.
- Search the agency inventory through the existing title/destination/origin/hotel query,
  active/closed view, capacity and nearest-departure ordering. Provide real pagination
  through the limit/offset contract instead of searching only the first loaded page.
- Present one tour and its own options at a time, using the engine's fact hierarchy and
  units. Show explicit missing facts, closed/source-missing warnings, separate source
  observation/update/capacity-confirmation times, and option-specific prices/capacity.
  Preserve mixed currencies/bases without constructing one incomparable quote. Existing
  photos and source/public links are reference material; external links open separately
  so unfinished lead work remains mounted.
- Revalidate on opening a selected detail or refreshing. A stale cached value during a
  failed refresh is labelled as stale; deleted/foreign/unavailable records have recovery
  and never clear parent work. Source-removed/departed own tours remain readable with
  warnings. Reading needs no tour-write capability and cannot trigger a crawl or booking.
- Preserve unsaved notes, optional fields, next-action edits and parent scroll through
  search/detail/back/close; restore trigger focus. Clear transient reference state on
  lead or agency change and logout; do not persist recent/selected tours to localStorage.
- If a landed lead has a verified existing tour source, expose a scoped shortcut labelled
  as source context. After task 021 this may be the tour on an accepted public request;
  use its stored agency/tour relation and recheck ownership through detail read. Otherwise
  start with search. Never infer a match from free text or create/change source evidence
  because the employee merely opens a tour. Task 021 is not required for manual search.
- Keep new reference UI/API/types in the leads domain for this first complete consumer.
  Reuse existing shared formatters/primitives; do not import private My tours components.
  Later actual consumers own extracting the reused reference or queries into app shared
  locations, rather than building an unused workspace framework now.

## 4. Scope

**In:**

- Agency tour read projection/detail API, localized lead-detail search/reference,
  truthful option facts, scoped existing-source shortcut and preservation of parent work.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Inbox integration and conversation-source projection | Task 011 is the later Instagram consumer |
| Copy/insert/share, prepared text, templates, AI, numeric checking of staff text | Founder chose viewing only |
| Saved selections/shortlists, quote/reservation or new lead-to-tour associations | Temporary inspection is not a domain mutation |
| Tour/capacity editing, crawl triggers or new data collection | Existing management and ingestion own these actions |
| Lead-detail redesign and broad My tours refactoring | Tasks 007/009 own the lead workflow; management UI remains separate |

## 5. Decisions and blockers

Product choices are resolved. Task 009 must land with manual list/detail/draft behavior.
No Instagram capture, inbox reference, Meta approval or reporting task is a prerequisite.
Later public-request source shortcuts reuse the verified relation when available; they
must not block the independent manual search/detail path.

## 6. Verification bar

- Own-tour detail works for an accepted agency reader with Instagram disabled; foreign/
  deleted IDs do not expose data. A reader without tour-write capability can inspect.
  Services/source timestamps and option flight/basis survive list/detail serialization.
- Search finds an option hotel beyond the first page. Unknown date/price/capacity remain
  explicit. Departed/source-removed own tours show warnings without implying bookability.
  Missing/changed records recover without losing unfinished lead work.
- Exercise differently priced hotel/room options, mixed currencies/bases, missing option
  price and conflicting tour/option capacity. No option borrows another's price, unknown
  basis is labelled and incomparable prices never form a single displayed quote.
- At 390px/fa and 1280px/en, type an unsaved note, edit an optional field and start a next
  action edit; open/search/inspect/back/close. Values and parent position survive without
  mutation; focus returns and changing lead/agency clears transient reference context.
- A manual lead without a source tour starts with search. When an existing accepted
  request source exists, its shortcut reads only the owned record; unavailable context
  remains recoverable. Viewing another tour changes no source, owner, activity or action.
- Verify scoped APIs independently and target authorization, option-price interpretation
  and parent-state retention. The entire manual reference is testable without an
  Instagram request, outbound send or public-request fixture.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Reference information/source/parent-state contract differs | Engine §2026-10 manual tour reference |
| Lead reference becomes available | `docs/e2-state.md` E2-11 / What exists; keep inbox integration pending |
| Agency projection gains durable visible fields | `docs/engine/e4-agency-shell.md` §2.7 |
| Viewing-only scope expands | `docs/product/mvp.md` E2-11 / Manual tour reference |
