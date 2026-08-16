# Task — Put each role's daily destinations in the mobile bottom bar

**Written:** 2026-08-15 · **Backlog:** E4 agency-shell follow-up (`docs/product/mvp.md`)
**Depends on:** founder approval of the five-item sets in §5
**Source:** approved planner UX audit navigation finding (2026-08-15)

This brief is approved but blocked. `docs/tasks/README.md` alone owns its status.

## 0. Working set

**Read:** `apps/pwa/AGENTS.md`, `docs/engine/e4-agency-shell.md` §3, and the files below.
**Do not read:** planner internals or unrelated dashboard pages.

```text
apps/pwa/src/components/dashboard/
  dashboard.constants.route-groups.tsx   canonical routes, groups, roles, and order
  dashboard.component.bottom-navbar.tsx  implementation surface
  dashboard.component.menu-items.tsx     role-filtered navigation precedent
```

Task-specific invariants:

- `RouteItem.roles` owns visibility; `false` means visible to every selected role.
- Labels stay in `dashboard.routes.*` and links use localized navigation helpers.
- The bottom bar has at most five stable destinations. The drawer remains the complete
  overflow navigation.

## 1. Outcome

On a phone, an agency and an administrator each receive five useful, role-valid destinations
instead of a shared hardcoded list that collapses to irrelevant or missing slots.

## 2. Evidence and reason

**[OBSERVED]** `bottomNavItems` hardcodes Dashboard, Inquiries, Users, Profile, and
Notifications. Role filtering removes the two admin-only middle items for an agency, leaving
three generic entries while My tours and Publishing calendar remain behind the drawer. The
comment above the array still describes unrelated Projects and Wallet concepts.

## 3. Decided behavior

After the item-set decision is recorded:

1. Define the role-specific five-item priorities from `RouteItems` next to the canonical
   route configuration; do not duplicate hrefs, labels, icons, or role rules in the navbar.
2. Filter the selected set through the same role logic as `MenuItems`. A configuration
   mistake must not render a dead route or more than five items.
3. Keep Dashboard first, preserve exact/subpath active-state behavior, and remove the stale
   product comment.
4. Keep every non-selected route available in the hamburger drawer. Do not redesign the
   drawer or add customizable navigation.

## 4. Scope

**In:** route-priority configuration and `dashboard.component.bottom-navbar.tsx`; message
files only if an existing route key is missing.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Hamburger/sidebar redesign | They remain the complete navigation and already work. |
| User-customizable items | No evidence or persistence contract. |
| Planner or route-content changes | Navigation only. |

## 5. Decisions and blockers

- **Agency set:** recommend Overview · My tours · Publishing calendar · Notifications ·
  Profile. My agency remains in the drawer because it is primarily setup/maintenance.
- **Admin set:** recommend Overview · Agencies · Inquiries · Notifications · Profile. The
  remaining operational tools stay in the drawer until evidence supports a different daily
  priority.

The founder must approve or replace both sets. Record the answer here, update the queue row
to `ready`, and then update the durable sidebar/mobile-navigation decision in
`docs/engine/e4-agency-shell.md` only when implementation lands.

## 6. Verification bar

At 390×844 in `fa` and `en`, sign in as an agency owner and an admin. Prove each approved
five-item set renders with no dead/duplicate route, every item navigates, subpath active
highlighting works, RTL order is coherent, and the drawer still exposes omitted routes.
Run `pnpm --filter pwa lint` and inspect its resulting diff.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Role-specific mobile navigation decision | `docs/engine/e4-agency-shell.md` §3 |
| Agency-shell milestone status or next step | `docs/e2-state.md` only if the active epic status changes |
| Product scope or priority | none expected |
