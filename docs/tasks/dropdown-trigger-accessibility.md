# Task — Make the shared Dropdown's custom trigger a real button

**Written:** 2026-08-18 · **Backlog:** none — accessibility defect found during the 2026-08-18 nav design pass
**Depends on:** nothing
**Source:** Approved UX design pass, 2026-08-18 (finding F5)

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns its queue
status. A `ready` brief is decision-complete; unresolved choices make it `blocked`.

## 0. Working set

**Read:** `apps/pwa/AGENTS.md`; `ui/atoms/ui.dropdown.tsx` and the `renderButton` call site in
`app/[locale]/dashboard/notifications/page.tsx`.
**Do not read:** the auth or agency modules. This brief changes one atom and verifies its
consumers.

**Files and precedents.**

```text
apps/pwa/src/ui/atoms/ui.dropdown.tsx:50-54                       The renderButton branch: `MenuButton as="div"`
apps/pwa/src/ui/atoms/ui.dropdown.tsx:56-75                       The default branch, which already renders a real MenuButton with focus-visible rings — the shape to converge on
apps/pwa/src/app/[locale]/dashboard/notifications/page.tsx:192     The remaining renderButton consumer
```

**Task-specific invariants.**

- The default (non-`renderButton`) branch is already correct — do not restyle it, and keep its
  `focus-visible` ring behavior as the reference for the fixed branch.
- Consumers pass their own `<button>` inside `renderButton`. A trigger must not end up as a
  button nested in a button; whichever element becomes the trigger, exactly one interactive
  element may remain.

## 1. Outcome

A `Dropdown` given a custom trigger is operable by keyboard and announced by a screen reader,
the same as one using the default trigger.

## 2. Evidence and reason

`[OBSERVED]` in the rendered DOM: `MenuButton as="div"` produces
`<div id="headlessui-menu-button-…" aria-haspopup="menu" aria-expanded="false">` — with
`aria-haspopup` and `aria-expanded` but no `role`, no `tabindex` and no accessible name. In the
accessibility snapshot the element appears as `generic`, so it is neither focusable nor
announced as a control.

The notifications filter partially escapes this because the `<button>` it passes is itself
focusable and carries a text label — but that leaves an interactive element nested inside the
menu trigger, which is the same defect wearing a hat. The dashboard nav's switcher had no such
escape; `agency-context-switcher.md` removes that consumer by building a dedicated component,
which leaves the notifications filter as the only one and this atom still wrong for the next
consumer that arrives.

`[HYPOTHESIS]` No user has reported this. It is fixed because it is cheap and because the atom
is shared, not because of observed complaints.

## 3. Decided behavior

Change the `renderButton` branch so the trigger element carries real button semantics:
`MenuButton` renders the element that receives focus, keyboard handling and the accessible
name, and `renderButton` supplies its contents rather than its own `<button>`.

Add an optional `buttonLabel?: string` prop, applied as `aria-label` on the trigger, for
triggers whose visible content is not sufficient as a name.

Update the notifications filter to pass its markup as trigger contents instead of a nested
`<button>`, keeping its current appearance exactly — this is a semantics change, not a visual
one.

## 4. Scope

**In:**

- The `renderButton` branch of `ui/atoms/ui.dropdown.tsx`, plus the new `buttonLabel` prop.
- The `renderButton` call site in `dashboard/notifications/page.tsx`.

**Out:**

| Deferred | Why it stays out |
|---|---|
| The dashboard nav switcher | `agency-context-switcher.md` replaces it with a dedicated component that is accessible by construction |
| Any visual redesign of Dropdown or its menu items | This brief changes semantics only |
| Auditing other atoms for the same pattern | A separate sweep; nothing here establishes its priority |

## 5. Decisions and blockers

None — this brief is decision-complete.

## 6. Verification bar

- On `/dashboard/notifications`, `Tab` reaches the category filter, `Enter` opens it, arrow
  keys move through options, `Enter` selects, `Escape` closes.
- The accessibility snapshot of that filter shows a `button` with an accessible name, and no
  interactive element nested inside another.
- The filter looks unchanged against its current rendering, at mobile and desktop widths, in
  both `fa` and `en`.
- Selecting a category still filters the list.
- `pnpm --filter pwa lint` passes.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | none — a component-level correction, not a durable contract |
| Milestone status, blocker, or next step | none |
| Product scope, priority, or gate | none |
