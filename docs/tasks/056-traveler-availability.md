# Task — Show travelers what is full and what to do next

**Written:** 2026-12-12 · **Product backlog:** E10-12, [mvp.md](../product/mvp.md)
**Depends on:** nothing
**Lands in:** this repository
**Source:** founder approval 2026-12-12 of the capacity plan and its UX research

## 0. Working set

**Read:** the pwa guide, `DESIGN_LANGUAGE.md` (foundations and public pages),
`e7-public-site.md` rendering invariants. **Do not read:** dashboard code.

```text
apps/pwa/src/app/[locale]/tours/tours.component.card.tsx       listing card
apps/pwa/src/app/[locale]/tours/tours.component.detail.tsx     tour page, dates, hotels, actions
apps/pwa/src/app/[locale]/tours/tours.component.book-form.tsx  date and hotel choices
apps/pwa/src/app/[locale]/tours/tours.component.request-form.tsx  "ask the agency"
```

## 1. Outcome

A traveler sees which dates and hotels are full, never starts a booking that will be
refused, and has a next step when the whole tour is full.

## 2. Evidence and reason

- [EVIDENCE-BACKED] Sold-out choices stay visible and disabled on
  [Eventbrite](https://mobbin.com/screens/99d395c6-cf5b-4789-8aaa-aa3d6b8f6319) and
  [TourRadar](https://www.tourradar.com/t/133232).
- [EVIDENCE-BACKED] A bare "out of stock" is a dead end
  ([Baymard](https://baymard.com/blog/handling-out-of-stock-products), e-commerce).
- [OBSERVED] The booking form hides full dates and full hotels.
- [OBSERVED] The public pages already show no "available" or "unknown" label. The API sends
  `seatsLeft` at 1 to 5 and no page shows it. A card and the tour facts lead with the next
  date even when that date is full and a later one is open.
- [PREFERENCE] The limit of 5 for showing seats left.

## 3. Decided behavior

- The card and the tour facts lead with the next open date; with none open, the next date.
- Full dates and hotel options stay in the booking form and tour page, disabled, with «تکمیل».
- A date with 1 to 5 seats says «N صندلی باقی مانده» in neutral tone. No urgency wording.
- A full tour replaces "Book" with "Ask the agency" and links to tours to the same
  destination; on a storefront, to the storefront's other tours.
- Still no "available" or "unknown" label. Before paying or requesting, the form says the
  agency confirms the seats when the date has no count.
- «تکمیل» is the one word for full across public and dashboard copy.

## 4. Scope

**In:** card, tour page, booking form, request form, partner storefront, both catalogs, and
FAQ or agency-page claims that mention capacity labels.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Waitlist or "notify me" | New capability, not approved |
| Agency screens | Already built |

## 5. Decisions and blockers

None — this brief is decision-complete.

## 6. Verification bar

- Rendered in `fa` and `en`, mobile and desktop: open, one full date, one full hotel, full
  tour, few seats, undated; direct page and storefront.
- A full choice cannot be selected by mouse, keyboard or a restored draft.
- Seats left never appears above 5.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | `e7-public-site.md` rendering invariant and card/detail notes |
| Milestone status, blocker, or next step | none |
| Product scope, priority, or gate | none |
