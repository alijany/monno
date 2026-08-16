# Task — Make composing a post shorter, safe, and always actionable

**Written:** 2026-08-15 · **Backlog:** E2-M5 follow-up (`docs/product/mvp.md`)
**Depends on:** nothing
**Source:** approved `/dashboard/planner` UX findings 1, 2, 7, and 9 (2026-08-15)

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns its status.

## 0. Working set

**Read:** `apps/pwa/AGENTS.md` and the planner files below. **Do not read:** crawler,
extraction, locations, or unrelated dashboard domains.

```text
apps/pwa/src/app/[locale]/dashboard/planner/
  planner.component.compose-modal.tsx      primary implementation surface
  planner.component.auto-reply-fields.tsx  existing comment-to-DM editor
  planner.types.ts                         Tehran/Jalali date helpers
  page.tsx                                 header compose entry (`initialDay = null`)
  planner.component.calendar.tsx           day-cell compose entry
apps/pwa/src/ui/molecules/confirm-modal.tsx discard-confirmation precedent
```

Task-specific invariants:

- Compose and display times are always Asia/Tehran. Use the helpers in `planner.types.ts`;
  never serialize a `TZDate` directly with `.toISOString()`.
- The visible calendar is Jalali under `fa` and Gregorian under `en`.
- A published Instagram post cannot be removed through this API variant. Keep that
  consequence visible before submission.
- New copy belongs under `dashboard.planner.*`, `fa.json` first.

## 1. Outcome

Opening compose always produces a future slot, keeps the chosen date visible near the
action, avoids asking for the same date twice, and protects entered work from accidental
dismissal. The common path fits materially better on a phone without changing publishing
semantics.

## 2. Evidence and reason

- **[OBSERVED]** After 20:00 Tehran, the current 20:00 default is in the past and disables
  submit; its explanation is roughly 700px below the action.
- **[OBSERVED]** A day-cell entry chooses a date, then the modal presents another full
  calendar. At 390×844 the form measured 1,633px inside a 678px viewport.
- **[OBSERVED]** Escape or backdrop dismissal clears a written caption with no warning.
- **[OBSERVED]** The native time control rendered a 12-hour meridiem inside the otherwise
  24-hour Persian planner.
- **[OBSERVED]** The square `object-cover` preview crops a wide image even though the file
  publishes without that crop, and the one-way publishing note is separated from submit.

## 3. Decided behavior

1. Add a Tehran-anchored next-valid-slot helper. A future day selected from the calendar
   keeps that day and defaults its time to 20:00. Header compose defaults to today at 20:00
   when still future, otherwise tomorrow at 20:00.
2. Keep the primary action live. On press, validate file, auto-reply, and slot in the same
   path; show the blocking reason adjacent to the footer and focus or scroll the offending
   control. Never leave a silent disabled action.
3. Keep a sticky-footer slot summary formatted with `formatTehranDateTime`. Put the one-way
   publishing note in the same footer before the action.
4. When opened from a day cell, show the selected date/time as a collapsed summary with a
   translated Change control. Reveal the existing calendar and time input only on Change.
   Header compose opens the picker expanded because no day was selected.
5. Keep the native time input for editing, but always echo the resolved slot beneath it in
   the app's own 24-hour formatting. Do not add guessed quick-time presets.
6. Intercept Escape and backdrop close when a file, non-empty caption, or modified
   auto-reply draft exists. Reuse `confirm-modal.tsx` with translated copy. Empty compose
   still closes directly.
7. Preview images uncropped with `object-contain` on a neutral background. Render the
   auto-reply feature as one compact title/toggle row while off; reveal its existing fields
   only after opt-in.
8. Preserve `publishNow`, token-expiry warnings, reset-on-open behavior, and `initialDay`
   changes. A reopened modal must never resurrect the previous post's slot or content.

## 4. Scope

**In:**

- `planner.component.compose-modal.tsx` and a focused next-slot helper in `planner.types.ts`.
- Translated slot, validation, disclosure, and discard-confirmation copy in `fa.json`, then
  `en.json`.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Quick-time presets | There is no evidence for which hours agencies use; the 24-hour echo fixes the observed defect without inventing a preference. |
| Draft persistence | A separate product capability; the discard guard covers accidental loss. |
| Image-format or dimension validation | Owned by `planner-image-pick-validation.md`. |
| Tour picker, AI captions, conflicts, carousels, or video | Separate product scopes and pipelines. |

## 5. Decisions and blockers

None — this brief is decision-complete.

## 6. Verification bar

Render at 1280×720, 1440×900, and 390×844 in `fa` and `en` with publishing requests
stubbed. Prove:

- opening header compose after 20:00 Tehran selects a future slot;
- day-cell compose preserves that day and keeps the calendar collapsed until Change;
- the resolved slot and one-way consequence are visible without body scrolling;
- invalid submission exposes and focuses its reason rather than presenting a dead action;
- Escape and backdrop dismissal preserve entered content when discard is canceled;
- a non-square image is not visually cropped;
- every visible time is 24-hour and Tehran-anchored, with RTL intact;
- `pnpm --filter pwa lint` is clean and its resulting diff is inspected.

Do not create or publish a real scheduled post during verification.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable compose behavior or rationale | `docs/engine/e2-engagement-agent.md` §8.1 |
| Planner milestone status or next step | `docs/e2-state.md` |
| Product scope or priority | none expected |
