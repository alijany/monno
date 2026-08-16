# Task — Keep the planner month visible and make every cell understandable

**Written:** 2026-08-15 · **Backlog:** E2-M5 follow-up (`docs/product/mvp.md`)
**Depends on:** nothing
**Source:** approved `/dashboard/planner` UX findings 6, 8, and 10 (2026-08-15)

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns its status.

## 0. Working set

**Read:** `apps/pwa/AGENTS.md` and the files below. **Do not read:** unrelated dashboard,
crawler, extraction, or location docs.

```text
apps/pwa/src/app/[locale]/dashboard/planner/
  planner.component.calendar.tsx    PlannerCalendar, DayCell, PostChip
  page.tsx                          header, failed banner, and DataView
  planner.api.ts                    board SWR key and request
  planner.component.post-modal.tsx  title and footer states only
  planner.types.ts                  calendar helpers and postStatusMeta
  planner.format.ts                 localized statusLabel
apps/pwa/src/app/[locale]/dashboard/my-tours/
  my-tours.api.ts                   keepPreviousData precedent
  page.tsx                          stale-data dimming and distinct empty states
```

Task-specific invariants:

- The 42-cell request window includes leading and trailing days; preserve it.
- Times stay Asia/Tehran and the display calendar stays Jalali under `fa`, Gregorian under
  `en`.
- Use logical RTL spacing and existing `postStatusMeta`/`statusLabel` vocabulary.
- Stub board responses; do not create scheduled posts for visual fixtures.

## 1. Outcome

Changing month never removes the calendar or its primary action. Each visible post can be
identified without relying on color alone, and an empty future day truthfully acts as the
compose target described by the page.

## 2. Evidence and reason

- **[OBSERVED]** At 390px captions disappear from chips and status is represented only by
  unexplained color; the auto-reply icon can overflow its pill.
- **[OBSERVED]** A month change produces a new SWR key without previous data. About 600ms
  after navigation, zero day cells and no New post action remain in the DOM.
- **[OBSERVED]** Empty-month guidance appears after a 42-cell grid and says Click a day,
  while only a 24×24 hover-revealed plus control opens compose.
- **[OBSERVED]** Every post modal is titled Scheduled post, published posts can render an
  empty footer, and the desktop cell minimum makes roughly 45% of the month fall below the
  720px planner viewport.

## 3. Decided behavior

1. Pass `keepPreviousData: true` to the existing board SWR call. Follow `my-tours`: use
   `isLoading && !data` for first load and dim stale data during validation.
2. Keep New post available while stale connection data is displayed. Scope the failed
   banner to the selected 42-cell window so a previous month's failure disappears during
   navigation.
3. Add a 16px square asset thumbnail to each chip. On narrow cells show thumbnail, time,
   and fixed-size markers; let caption disappear. On wider cells use remaining width for a
   truncated caption. Keep the full accessible name and `shrink-0` auto-reply marker.
4. Render a compact wrapping status legend above the grid on every viewport, using the
   existing status tone and localized label. It is explanatory text, not a filter.
5. Move empty-month guidance above the grid. For connected accounts, make each eligible
   future day cell a keyboard-accessible compose target while preserving chip buttons as
   separate actions; chip activation must not bubble into compose. Past days remain inert.
6. Use `min-h-20 lg:min-h-24` for day cells. Do not modify `DashboardLayout`.
7. Title the post modal with its localized status or one neutral title true for every
   status. Do not render a footer when the current post has no footer actions.

## 4. Scope

**In:** `planner.component.calendar.tsx`, `page.tsx`, `planner.api.ts`, the post modal title
and footer conditions, and only necessary `dashboard.planner.*` messages.

**Out:**

| Deferred | Why it stays out |
|---|---|
| List, week, or day views | The list is a separate ready brief; other views lack evidence. |
| Drag-to-reschedule | Large touch, accessibility, and irreversible-action surface. |
| Dashboard shell restructuring | Affects every dashboard screen. |
| Compose-modal changes | Owned by `planner-compose-flow.md`. |

## 5. Decisions and blockers

None — this brief is decision-complete.

## 6. Verification bar

At 1280×720, 1440×900, and 390×844 in `fa` and `en`, use synthetic posts covering every
status and a deliberately delayed next-month response. Prove:

- around 600ms after changing month, day cells and New post remain in the DOM while stale
  content is visibly dimmed;
- the failed banner reflects only the selected window;
- a 390px chip is identifiable by thumbnail/time, contains its marker, and exposes status
  without color-only meaning;
- empty guidance precedes the grid, an eligible day opens compose by pointer and keyboard,
  and clicking a chip opens only that post;
- published/non-editable posts have truthful titles and no empty footer;
- Jalali/Gregorian labels, Tehran times, RTL, and cell density remain correct;
- `pnpm --filter pwa lint` is clean and its resulting diff is inspected.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable planner behavior or rationale | none expected |
| Planner milestone status or next step | `docs/e2-state.md` |
| Product scope or priority | none expected |
