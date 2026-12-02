# Task — Give travelers a profile outside the panel

**Written:** 2026-12-02 · **Product backlog:** none
**Depends on:** nothing; independent of 040
**Lands in:** this repository
**Source:** founder approval 2026-12-02, step 3 of separating the audiences

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns whether it
is queued or in the backlog.

## 0. Working set

**Read:** `apps/pwa/AGENTS.md`, `DESIGN_LANGUAGE.md` (shared foundations and the public and
auth rules), the files below and `docs/engine/e7-public-site.md` §Sign-in and landing.
**Do not read:** agency, Instagram or crawler docs.

**Files and precedents.**

```text
apps/pwa/src/app/[locale]/dashboard/profile/page.tsx      form to extract
apps/pwa/src/app/[locale]/dashboard/profile/profile.modal.phone-change.tsx
apps/pwa/src/app/[locale]/orders/layout.tsx, page.tsx     precedent: signed-in page in the
                                                          public shell, noindex, own catalog
apps/pwa/src/components/layout/layout.component.account-menu.tsx   Profile link
apps/pwa/src/components/auth/auth.component.modal.tsx     intentForRedirect
```

**Task-specific invariants.**

- A nested `NextIntlClientProvider` replaces the inherited catalog, so the new layout must
  re-send `ROOT_CLIENT_NAMESPACES`.
- Do not ship the whole `dashboard` namespace to the public page.

## 1. Outcome

A traveler books, follows bookings and edits their name, picture and phone without ever
seeing the agency panel.

## 2. Evidence and reason

Observed: the public account menu's Profile link opens `/dashboard/profile`, which renders
`DashboardLayout` with the panel sidebar and bottom bar. `/orders` already uses the public
shell. Traveler order notifications already reach them by email or SMS with an order link
(`docs/engine/notifications.md`).

## 3. Decided behavior

- Add `/profile` in the public shell: `ProtectedRoute` and `RootLayout`, `noindex`, no
  canonical, following `/orders`.
- Extract the form and phone-change modal into `src/components/profile/`. Render the same
  component at `/profile` and `/dashboard/profile`; panel users stay in the panel.
- Move the strings from `dashboard.profile` to a top-level `profile` namespace, sent by the
  `/profile` layout and the dashboard layout.
- The public account menu's Profile link opens `/profile` for every account. The dashboard
  sidebar keeps `/dashboard/profile`.
- A signed-out visit to `/profile` returns there after login, with the neutral login copy.
- Validation, upload and phone-change behavior do not change.

## 4. Scope

**In:**

- The new route and layout, the extracted component, both callers, the namespace move in
  `fa.json` and `en.json`, and the account-menu link.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Traveler notification center in the public shell | Order pages and email or SMS already carry each event |
| Panel menus per workspace | Brief 040 |
| New profile fields, email change or account deletion | Not approved |

## 5. Decisions and blockers

None — this brief is decision-complete.

## 6. Verification bar

Run at desktop and phone width:

- An account with only a `user` role goes from header sign-in to `/orders` to Profile and
  back without any dashboard sidebar or bottom bar.
- Saving a name at `/profile` shows the new name at `/dashboard/profile`, and the reverse.
- The phone-change modal opens on both pages when SMS is enabled.
- No `MISSING_MESSAGE` on either page in `fa` or `en`.
- Signed out, `/profile` goes to login and returns to `/profile`.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | `docs/engine/e7-public-site.md` §3 Surfaces (add `/profile`) and §Sign-in and landing; `docs/engine/e4-agency-shell.md` §3 `/dashboard/profile` row |
| Milestone status, blocker, or next step | none |
| Product scope, priority, or gate | none |
