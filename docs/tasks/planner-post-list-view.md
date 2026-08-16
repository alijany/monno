# Task — Make every monthly post reachable from a planner list

**Written:** 2026-08-15 · **Backlog:** E2-M5 follow-up (`docs/product/mvp.md`)
**Depends on:** `planner-calendar-readability.md`
**Source:** approved planner UX finding 3 and founder decision for two views on one screen
(2026-08-15)

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns its status.

## 0. Working set

**Read:** `apps/pwa/AGENTS.md`, the planner files below, and the `my-tours` list precedent.
**Do not read:** crawler, extraction, locations, or unrelated dashboard domains.

```text
apps/pwa/src/app/[locale]/dashboard/planner/
  page.tsx                           view/month URL state and shared DataView
  planner.component.calendar.tsx     +N overflow control
  planner.component.post-modal.tsx   existing shared post detail
  planner.api.ts                     one board SWR key and mutations
  planner.types.ts                   Tehran formatting and status tones
  planner.format.ts                  status/failure wording
apps/pwa/src/app/[locale]/dashboard/my-tours/
  page.tsx                           filter, count, loading, and empty-state precedent
  my-tours.component.card.tsx        readable row/card precedent
```

Task-specific invariants:

- Calendar and list are two views of one route, month window, SWR key, and post modal.
- Times stay Asia/Tehran and use the locale's Jalali/Gregorian calendar.
- Both agency roles currently hold `post:write`; do not invent a read-only variant.
- Use synthetic board data and distinct `dashboard.planner.*` translation keys.

## 1. Outcome

Every post in the selected month is reachable, including the fourth and later posts hidden
behind a calendar cell's overflow count. Agencies can scan and filter readable rows without
leaving the planner or learning a second detail surface.

## 2. Evidence and reason

- **[OBSERVED]** Day cells render at most three chips; `+N more posts` is plain text, so
  later posts cannot be opened, edited, rescheduled, or deleted anywhere in the UI.
- **[OBSERVED]** At desktop widths a chip preserves only a few caption characters; at
  390px it communicates little beyond time and color.
- **[DECIDED]** Calendar answers where the monthly gaps are; a list answers what exists and
  needs attention. They remain views of one planner route, not separate navigation items.

## 3. Decided behavior

1. Add a Calendar/List pill switch near month navigation using the `my-tours` `aria-pressed`
   pattern. Persist explicit choice as `?view=calendar|list`; URL state is the only stored
   preference.
2. With no explicit URL choice, default to list below `lg` and calendar at `lg` and above.
   An explicit URL value always wins and survives refresh.
3. The list stays inside the selected calendar month and sorts ascending by slot. Do not
   add search, sort controls, pagination, or an upcoming-across-months mode.
4. Each row shows asset thumbnail, full localized Tehran date/time, existing status badge,
   up to two caption lines, auto-reply marker/sent count, and inline failure title when
   failed. Clicking the row opens the existing `PostModal`.
5. Add All/Scheduled/Published/Failed status pills and a result count. Distinguish an empty
   month from an empty filtered result, following `my-tours`; the empty month keeps compose
   as its exit.
6. Turn `+N more posts` into a button that switches to list with `day=YYYY-MM-DD` scope.
   Represent status scope in the URL as well. Clearing a day/status filter returns to the
   full selected month.
7. Keep month navigation and the existing failed-post direct links in both views; the
   failed-banner heading may link to `view=list&status=failed`.
8. Both views consume the same board data and mutation refresh path. Do not create a second
   SWR key or duplicate connection/error handling.

## 4. Scope

**In:** a domain-local `planner.component.post-list.tsx`, view/filter URL state in
`page.tsx`, the calendar overflow control, and necessary `fa`/`en` list messages.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Cross-month upcoming feed | Different window and empty-state model. |
| Search, sort controls, pagination, or bulk actions | A monthly list is small; no observed need justifies them yet. |
| Separate route/sidebar item or another post modal | Explicitly rejected by the approved information architecture. |
| Calendar drag-and-drop or compose changes | Separate scopes. |

## 5. Decisions and blockers

No unresolved decisions. This brief is blocked only until its calendar dependency lands.

## 6. Verification bar

At 1280×720, 1440×900, and 390×844 in `fa` and `en`, stub a selected month containing five
posts on one day plus published, failed, and auto-reply examples. Prove:

- the fourth and fifth posts open through list rows;
- the calendar overflow button opens a day-scoped list and its scope can be cleared;
- status filters, counts, and the two empty states are correct;
- `?view=list` survives refresh, mobile defaults to list, and explicit choice wins;
- editing or deleting through the shared post modal updates both views without reload;
- month changes and filters never blank existing content;
- RTL and Tehran/Jalali/Gregorian rendering remain correct;
- `pnpm --filter pwa lint` is clean and its resulting diff is inspected.

Do not create real scheduled posts during verification.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Two-view planner decision and rationale | `docs/engine/e2-engagement-agent.md` §8.1 |
| Planner milestone status or next step | `docs/e2-state.md` |
| Product scope or priority | none expected |
