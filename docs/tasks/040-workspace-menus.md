# Task — Show each panel its own menu

**Written:** 2026-12-02 · **Product backlog:** none
**Depends on:** the public account menu and landing rules (`docs/engine/e7-public-site.md`
§Sign-in and landing)
**Lands in:** this repository
**Source:** founder approval 2026-12-02, step 2 of separating the audiences

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns whether it
is queued or in the backlog.

## 0. Working set

**Read:** `apps/pwa/AGENTS.md`, `DESIGN_LANGUAGE.md` §Dashboard surfaces, the files below,
`docs/engine/e4-agency-shell.md` §2.8 ("The panel carries both axes") and §3 (sidebar and
bottom bar). **Do not read:** Instagram or crawler docs.

**Files and precedents.**

```text
apps/pwa/src/components/dashboard/
  dashboard.constants.route-groups.tsx    route table, sidebar groups, bottom bar sets
  dashboard.component.menu-items.tsx      sidebar and drawer
  dashboard.component.bottom-navbar.tsx   phone bar
  dashboard.component.context-switcher.tsx  role and agency sections to extend
apps/pwa/src/components/layout/layout.component.account-menu.tsx
                                          precedent: which panels an account has
apps/pwa/src/app/[locale]/dashboard/partner/partner.api.ts   useMyPartner(enabled)
```

**Task-specific invariants.**

- A workspace is a display choice. It never grants access: `RoleProtectedRoute`, the API
  guards and the agency permission list stay as they are.
- An agency role must not unlock a platform-role route (§2.8).
- A user with no membership must still reach `/dashboard` and `/dashboard/agency`, because
  agency setup starts there.

## 1. Outcome

A partner sees partner links, an agency sees agency links and an admin sees admin links.
Someone who is more than one of these switches between them in the existing switcher.

## 2. Evidence and reason

Observed in code: agency routes in `RouteItems` use `roles: false`, so every account gets
them. `bottomNavRoutes` has only `agency` and `admin`, so partners and travelers get the
agency bar on phones. Seeded dev accounts cover each case: an approved partner without an
agency, a rejected partner, an agency owner, an admin who also holds `user`, and an agency
owner who is also an approved partner.

## 3. Decided behavior

**Workspaces.** `agency`, `partner` and `admin`. An account has:

- `admin` with an accepted platform `admin` role;
- `agency` with an accepted membership;
- `partner` with an accepted `user` role and any partner application.

**Active workspace.** The current route decides, even when the account does not have that
workspace yet (agency setup, first partner application):

- `/dashboard/partner` and below: `partner`;
- routes whose `roles` is `[Role.ADMIN]`, and below: `admin`;
- `/dashboard/profile` and `/dashboard/notifications`: the last active workspace, stored in
  `localStorage` and cleared on sign-out; without a valid one, the first the account has in
  the order admin, agency, partner; without any, only the account group shows;
- every other dashboard route: `agency`.

**Sidebar and drawer.** Show the active workspace's group, then the account group (My
bookings, Profile, Notifications):

- `agency`: today's "your agency" group, unchanged. Without a membership, only Overview and
  My agency.
- `partner`: Sales partnership (`/dashboard/partner`) and, once approved, Storefront
  (`/dashboard/partner/storefront`). Move Sales partnership out of the account group.
- `admin`: today's administration group, unchanged.

Keep the existing Instagram-availability filter.

**Bottom bar.** `agency` and `admin` keep their sets (without a membership, `agency` shows
only Overview and My agency). `partner` gets Sales partnership, Storefront when approved, My
bookings and Profile. With no workspace it shows My bookings and Profile.

**Switcher.** Replace the role section with a workspace section, shown when the account has
two or more. Choosing one opens its home: `/dashboard`, `/dashboard/partner` or
`/dashboard/agencies`. The agency section stays, shown only in the `agency` workspace. The
identity subtitle names the agency in `agency` and the workspace otherwise.

**Selected role.** `selectedRole` stays for analytics and existing consumers. It follows the
active workspace: `admin` selects the admin role and the others select `user` when the
account holds it. It no longer filters the menus.

## 4. Scope

**In:**

- The four dashboard components above and one new hook or utility for the active workspace.
- `fa` and `en` keys for the workspace names and Storefront.

**Out:**

| Deferred | Why it stays out |
|---|---|
| The public `/profile` page | Already built; only the panel keeps `/dashboard/profile` |
| New platform roles for partner or traveler | Partnership is an application and agency access a membership |
| Separate subdomains, apps or logins | Rejected 2026-12-02 |
| Changing which screens each agency or admin set contains | Not part of this outcome |

## 5. Decisions and blockers

None — this brief is decision-complete.

## 6. Verification bar

Run at desktop and phone width, with seeded accounts:

- An approved partner without an agency sees no agency or admin link in the sidebar, drawer
  or bottom bar.
- An agency owner sees no admin link, and Sales partnership only after switching.
- An admin who also holds `user` opens `/dashboard/agencies` and sees only admin links.
- An owner who is also a partner switches both ways; the menu, bottom bar and page agree,
  and the choice survives opening Profile.
- A new user arriving through `/login?intent=signup` can finish agency setup.
- A user without an application can open `/dashboard/partner` from `/for-partners` and apply.
- Opening an admin URL as a partner is still refused.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | `docs/engine/e4-agency-shell.md` §2.8 axes bullet and §3 sidebar and bottom bar; `apps/pwa/DESIGN_LANGUAGE.md` role switcher rule |
| Milestone status, blocker, or next step | none |
| Product scope, priority, or gate | none |
