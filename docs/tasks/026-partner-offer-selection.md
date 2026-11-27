# Task — Let approved partners browse open offers and choose the ones they promote

Filename: `026-partner-offer-selection.md`.

**Written:** 2026-11-27 · **Product backlog:** E10-3 (`docs/product/mvp.md` §E10)
**Depends on:** 024 (partners) and 025 (offers) landed
**Lands in:** this repository — see `AGENTS.md` §Boilerplate and derived projects
**Source:** founder decisions 2026-11-27, `docs/discovery/partner-tour-sales.md`
§Agency offers and partner storefronts (first three bullets)

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns whether it
is queued or in the backlog. A `ready`/`decision-complete` brief has no unresolved choice;
unresolved choices make it `blocked`.

## 0. Working set

**Read:** the discovery section named in Source; `docs/engine/partner-sales.md`
(§Partners, §Agency offers); the precedents below.
**Do not read:** crawler and extraction internals, Instagram, lead code, payments docs,
`docs/archive/`.

**Files and precedents.**

```text
apps/core-api/src/partner/                        partner module from 024 (caller resolution, status)
apps/core-api/src/tour/tour.public.service.ts    public listing query and filters to reuse
apps/core-api/src/tour/dtos/public-tour.dto.ts   destination / departureFrom / departureTo / limit / offset query DTO
apps/core-api/src/tour/tour.visibility.ts        publicVisibilityWhere()
apps/pwa/src/app/[locale]/tours/tours.component.browser.tsx, tours.component.filters.tsx, tours.component.card.tsx
                                                 card + filter layout precedent
apps/pwa/src/app/[locale]/dashboard/partner/     partner page from 024 (add tabs here)
```

**Task-specific invariants.**

- Only `approved` partners can read the catalog or change their selection. Every other
  state answers 403 `partner.not_approved`. The partner is resolved from `@CurrentUser()`.
- The catalog lists exactly the offers 025 defines as listable: `open`, tour passes
  `publicVisibilityWhere()`, agency active.
- Commission and earnings appear only on partner-authenticated endpoints, never on a public
  one.

## 1. Outcome

An approved partner can browse every tour currently open to partners. For each tour they see
the agency, dates, price range, capacity state, inclusions, cancellation policy, commission
rate and what they would earn per traveler. They choose which tours to promote and arrange
their order. Their selection is the list that will appear on their storefront. A chosen tour
that later closes or stops being listed stays in the selection, marked unavailable with the
reason.

## 2. Evidence and reason

Observed after 024 and 025: partners and open offers exist, but a partner has no way to see
offers or record what they promote. Brief 028's storefront renders this selection.

## 3. Decided behavior

1. **Entity.** `PartnerSelectionEntity` has `partner`, `offer`, `position` (integer) and
   `selectedAt`, with `(partner, offer)` unique.
2. **API** for the caller's approved partner:
   - `GET /partners/me/offers` returns the catalog.
     - Filters: `destination`, `departureFrom`, `departureTo`, `limit` and `offset`, reusing
       the public DTO fields.
     - Each item has:
       - tour summary: title, destination, origin, departure and return dates, nights,
         first image;
       - agency name;
       - price from/to with currency and price basis;
       - capacity status;
       - inclusions (`services`);
       - `cancellationPolicy`;
       - `commissionBasisPoints`;
       - earnings from/to;
       - `selected`.
   - `GET /partners/me/selections` returns the selection in `position` order. Each row
     carries `available` and, when unavailable, `reason`: `closed` or the listing blocker.
   - `PUT /partners/me/selections/:offerId` selects, appending at the end. It is idempotent
     and refuses an offer that is not listable.
   - `DELETE /partners/me/selections/:offerId` unselects and is idempotent.
   - `PUT /partners/me/selections/order` takes the complete ordered id list. A list that is
     not exactly the current selection answers `partner.selection_mismatch`.
3. **PWA.** `/dashboard/partner` gains tabs, shown only to approved partners:
   - "Offers": catalog cards with the filters and a select toggle, rendered through
     `DataView`;
   - "My selection": ordered rows with up and down buttons (no drag-and-drop dependency),
     remove, and unavailable rows muted with their reason.
4. **Earnings display.** Earnings are shown per traveler, with the price basis label. The
   values are the server's; the client does no arithmetic on money.

## 4. Scope

**In:** the selection entity, catalog and selection endpoints, PWA tabs, `partner` messages.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Storefront address and per-tour link copy | Brief 028, once the links resolve. |
| Attribution, orders, earnings ledger | Briefs 029 and the founder's checkout work. |
| Notifying partners when a selected offer closes | Not requested. |
| Selection limits | No decision; none. |

## 5. Decisions and blockers

None — this brief is decision-complete.

## 6. Verification bar

- **Catalog:**
  - An approved partner sees only listable offers.
  - A closed offer, a departed tour and a suspended agency's tour are all absent.
  - A pending or suspended partner gets 403 `partner.not_approved`.
- **Selection changes:**
  - Select twice leaves one row; unselect twice succeeds.
  - Reorder with a missing or extra id answers `partner.selection_mismatch`.
- **Unavailable rows:** after the agency closes a selected offer, the row is still returned
  with `available: false, reason: 'closed'`.
- **Earnings:** catalog values equal `floor(price × bp / 10000)` for both ends of the
  range.
- **Rendering:** both tabs render with data, empty and error states in `fa` and `en` at
  375px and 1280px.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | `docs/engine/partner-sales.md` §Partner selection. |
| Milestone status, blocker, or next step | None. |
| Product scope, priority, or gate | None. |
