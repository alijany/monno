# Task — Let an agency manage availability from one list of dates

**Written:** 2026-12-12 · **Product backlog:** E10-12, [mvp.md](../product/mvp.md)
**Depends on:** nothing
**Lands in:** this repository
**Source:** founder approval 2026-12-12 of the capacity plan and its UX research

## 0. Working set

**Read:** the pwa guide, `DESIGN_LANGUAGE.md` (foundations and dashboard), and the files
below. **Do not read:** crawler and payment docs.

```text
apps/pwa/src/app/[locale]/dashboard/my-tours/my-tours.component.seats.tsx     date rows
apps/pwa/src/app/[locale]/dashboard/my-tours/my-tours.component.capacity.tsx  chip, hotel rows
apps/pwa/src/app/[locale]/dashboard/my-tours/my-tours.component.detail.tsx    Availability section
apps/pwa/src/app/[locale]/dashboard/my-tours/my-tours.component.card.tsx      list row action
```

## 1. Outcome

Staff answer "can this date still be sold, and how many seats?" on one row per date, and
switch a hotel off beside its price.

## 2. Evidence and reason

- [EVIDENCE-BACKED] One switch, one count and the booked number together is the familiar
  form: [Rover](https://mobbin.com/screens/53e0a2f0-3c10-49fa-b4ef-b06d3dadb155).
- [EVIDENCE-BACKED] A switch applies at once; a typed value needs its own save
  ([NN/g](https://www.nngroup.com/articles/toggle-switch-guidelines/)).
- [HYPOTHESIS] Staff understand it unaided. Not tested with users.

## 3. Decided behavior

- Each upcoming date: the date (or "date not announced"), an «باز برای فروش» switch that
  saves at once, a seat count with its own save, and one line with booked and left seats
  linking to that date's bookings.
- A date whose counted seats are gone says it is full because of bookings while its switch
  stays on, so staff know to raise the count.
- Each hotel option has the same switch, labelled as applying to every date.
- The separate tour-level status block is removed; the header chip shows «تکمیل» only when
  the tour is sold out.
- List action «پر شد» marks every upcoming open date full and offers undo, which reopens only
  the dates it changed. Reopening works from the list for a one-date tour; with several
  dates it opens the tour page.
- A crawled tour says the automatic reading no longer changes what staff set.

## 4. Scope

**In:** the my-tours list, tour page and their copy in both catalogs.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Public pages | 056 |
| Bulk seat entry, calendar view | Not observed as a need |

## 5. Decisions and blockers

None — this brief is decision-complete.

## 6. Verification bar

- Rendered in `fa` and `en`, mobile and desktop: one date, several dates, undated, full by
  flag, full by bookings, crawled, settled.
- Undo restores exactly the previous open dates.
- The switch and count work by keyboard and announce the date they belong to.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | `e4-agency-shell.md` my-tours screen description |
| Milestone status, blocker, or next step | none |
| Product scope, priority, or gate | none |
