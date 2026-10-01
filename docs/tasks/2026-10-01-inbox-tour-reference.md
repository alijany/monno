# Task — Consult tour and hotel-option facts while reading a conversation

**Written:** 2026-10-01 · **Product backlog:** E2-11 (`docs/product/mvp.md`)
**Depends on:** the current lead sequence through `2026-10-01-lead-learning-reports.md`
(founder-selected scheduling); the landed inbox context from `2026-10-01-instagram-lead-capture.md`
**Source:** Founder direction and follow-up answers, 2026-10-01: tour facts in inbox and
lead detail, viewing only, scheduled after the current lead work.

## 0. Working set

**Read:** both app guides; PWA design language shared/dashboard contracts;
`docs/engine/e2-engagement-agent.md` §2026-10 manual tour reference and Manual DM inbox
implementation; the landed inbox lead selector/draft contract from the capture brief.
**Do not read:** the future AI answer engine, billing, crawler implementation, Meta review
references or the planner tour-picker backlog. No new platform API contract is needed.

**Files and precedents.**

```text
apps/core-api/src/tour/tour.me.controller.ts              scoped list and present helper
apps/core-api/src/tour/tour.service.ts                    listForAgency / getOwnOrThrow
apps/core-api/src/tour/dtos/my-tour.dto.ts                MyTour / MyTourVariant / toMyTour
apps/core-api/src/tour/tour.entity.ts                     services and source observation
apps/core-api/src/tour/tour-variant.entity.ts             option flight, price basis and capacity
apps/core-api/src/publishing/published-media.entity.ts    optional existing tour relation
apps/core-api/src/engagement/engagement-message.service.ts  toConversationResponse
apps/core-api/src/engagement/dtos/engagement-message.dto.ts  bounded source projection
apps/pwa/src/app/[locale]/dashboard/inbox/page.tsx        DirectMessagesTab / ConversationPanel
apps/pwa/src/app/[locale]/dashboard/inbox/inbox.api.ts    existing query and send boundaries
apps/pwa/src/app/[locale]/dashboard/my-tours/             search/unknown-fact precedents, not importable UI
apps/pwa/src/libs/format/format.tour.ts                   existing price/unknown formatting
apps/pwa/src/ui/molecules/modal/                         inspect actual shared modal implementation
apps/pwa/src/messages/fa.json                            dashboard.inbox and reference wording
apps/pwa/src/messages/en.json                            matching English keys
```

**Task-specific invariants.**

- Reading is independent of lead existence, tour-write permission and the DM response
  window. Existing send guards and idempotent request keys remain authoritative.
- The source post identifies thread origin, not every later lead's interest or acquisition.
  Browsing does not create any association or response/ownership activity.
- Hotel/room prices, units and capacities belong to their own option. A headline minimum
  is not the price of whichever hotel happens to be open.

## 1. Outcome

While reading a DM, an employee can find the agency's tour, inspect its dates, hotel/room
options, price units, capacity, services and source evidence, then return to exactly the
same conversation and unfinished reply. They continue writing the reply themselves.

## 2. Evidence and reason

On 2026-10-01, the authenticated inbox at 1280px/en and 390px/fa showed the conversation
and composer but no tour reference. The separate My tours page exposed management
controls and missing-price/capacity states. These were rendered observations with separate
200 responses from `/engagement/conversations` and `/tours/me`; no customer send occurred.
The inspected test conversations had expired reply windows, so this is not active-send
evidence. The 390px inbox's composer extended below the initial visible content area,
which makes preserving parent scroll and a reachable return especially relevant.

Code evidence: `TourMeController` has a scoped list but no GET by ID. `toMyTour` omits
stored services/source-observation time; its options omit flight type and price basis.
`ConversationPanel` exposes only post context, and `DirectMessagesTab` retains drafts
in memory for the mounted agency. Navigating to another page is not a safe substitute
for in-place reference. The current desktop main area is too narrow for three useful panes.

## 3. Decided behavior

- Implement the engine's manual-reference information and truthfulness contract. Extend
  `MyTour` with optional stored services and source-observation time, and options with
  their own flight type/price basis. Add `GET /tours/me/:id` returning `{ tour: MyTour }`
  through `getOwnOrThrow`, using agency read. Keep list/detail projection consistent.
  No entity schema or write endpoint is required for these existing fields.
- Add "Tour information" to the selected DM, including when sending is unavailable.
  Search the existing agency list by title/destination/origin/hotel, active/closed view,
  capacity and nearest-departure ordering. Include a real next-page path using the
  existing limit/offset contract; do not silently cap selection at the first 100 rows.
- On desktop, the open reference replaces the conversation-list pane while the selected
  thread remains visible. On narrow screens use the shared accessible sheet/modal with
  search, detail and an explicit return. Parent state stays mounted. Preserve draft text,
  request key, selected lead, loaded history, filters and scroll; restore trigger focus.
- Present one inspected tour and its own options at a time. Follow the engine's fact
  hierarchy and price-unit rules; show unknowns, closed/source-missing warnings and
  separate observation/update/capacity-confirmation times. Revalidate on opening/detail
  refresh, with honest stale/error states. Existing photos and source/public links are
  reference material, not attachment or share actions. Use external/new-tab navigation
  for those links so unfinished panel work remains mounted.
- Extend the existing conversation source response with optional `tourId` only when the
  stored source media and tour belong to this agency/account context. Label its shortcut
  "Tour from the source post". Recheck ownership through the detail endpoint. No stored
  relation means normal search, and an unavailable relation yields an explicit recoverable
  state. Do not backfill, infer a tour, or update the selected lead.
- Keep new frontend reference UI/API/types inside the inbox domain for this first
  consumer. Reuse existing shared formatters/primitives; do not import private My tours
  components. The next brief owns extracting what both consumers actually share.
- Clear transient reference state on agency/conversation change and logout. Merely reading
  must not call a write/send endpoint, save a tour selection or emit a lead activity.

## 4. Scope

**In:**

- Agency tour read projection/detail endpoint, safe existing-source shortcut, localized
  in-place tour search/detail in the DM workspace, and parent-state preservation.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Lead-detail entry | Next brief reuses the complete reference |
| Copy/insert/share, prepared text, templates, AI, numeric checking of staff text | Founder chose viewing only |
| Saved selections, shortlist, quote/reservation, new lead attribution | Inspection is temporary, not a domain mutation |
| Comment-composer integration, new messaging transport or permissions | Existing DM is the initial inbox context |
| Tour/capacity editing, crawl triggers, new data collection, planner tour picker | Existing management and ingestion own these actions |
| Broad inbox or My tours redesign | Only reference integration and directly affected responsive layout belong here |

## 5. Decisions and blockers

Product choices are resolved. The queue gate is the founder's requested order after
the existing lead sequence; preserve the landed connected-capture lead selector and
send context. Reference itself does not require reporting data or Meta review approval.

## 6. Verification bar

- Own-tour detail works for an accepted agency reader; foreign/deleted IDs do not expose
  data. A reader without tour-write capability can inspect. Services/source timestamps
  and option-specific flight/basis survive list/detail serialization, with no raw/admin data.
- Search finds an option hotel beyond the first page. Unknown date/price/capacity remain
  explicit. Opening a departed/source-removed tour shows its state without presenting it
  as bookable; missing and changed records have recovery without losing the conversation.
- Exercise two differently priced hotel/room options, mixed currencies/bases, a missing
  option price and conflicting tour/option capacity. No option borrows another's price,
  unknown basis is labelled, and incomparable prices never form a single displayed quote.
- A known source-tour link opens only its own scoped record. Free-form/unlinked sources
  work through search; an absent or inaccessible shortcut cannot write lead attribution.
- At 390px/fa and 1280px/en, open/search/detail/back/close preserves typed reply, selected
  lead, history and scroll. Repeat with a pending send request key without initiating a
  second send. Agency/thread changes clear transient reference context. Verify keyboard
  focus, sheet dismissal, labelled controls and a reachable return above mobile navigation.
- Reference works for an expired DM while send remains disabled; opening it does not
  modify reply text, ownership or lead activity. Use isolated local fixtures/mocked
  transport for eligible/pending-send states; real Instagram sends are not part of this task.
- Check corresponding scoped API responses separately and target tests at authorization,
  option-price interpretation and parent-state retention. No test-suite-wide claim is made.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Reference, source shortcut or data presentation contract differs | Engine §2026-10 manual tour reference |
| Inbox reference becomes available | `docs/e2-state.md` E2-11 / What exists; keep lead-detail work pending |
| Agency projection gains durable visible fields | `docs/engine/e4-agency-shell.md` §2.7 |
| Scope changes beyond read-only reference | `docs/product/mvp.md` E2-11 / Manual tour reference |
