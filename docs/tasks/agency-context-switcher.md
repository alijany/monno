# Task — Let a member of several agencies choose which one they are working in

**Written:** 2026-08-18 · **Backlog:** none — `docs/engine/e4-agency-shell.md` §6, "Select among multiple agency memberships"
**Depends on:** `agency-memberships-endpoint.md` (supplies the agency names this UI renders)
**Source:** Approved UX design pass, 2026-08-18, with three decisions taken by the user:
one merged control with role/agency sections; switching lands on `/dashboard`; the trigger's
accessibility defect is fixed as part of this work.

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns its queue
status. A `ready` brief is decision-complete; unresolved choices make it `blocked`.

## 0. Working set

**Read:** `apps/pwa/AGENTS.md`; `components/auth/auth.context.provider.tsx`,
`components/auth/auth.constants.roles.ts`, `components/auth/auth.utils.tokens.ts`,
`components/dashboard/dashboard.component.menu-items.tsx`, `libs/api/api.util.fetcher.ts`,
`libs/api/api.util.stream-fetcher.ts`. Read `guards/agency-context.guard.ts` in core-api once,
for the header contract only.
**Do not read:** the rest of core-api, `docs/crawler/`, the planner and my-tours internals.
No backend change belongs to this brief.

**Files and precedents.**

```text
apps/pwa/src/components/auth/auth.utils.tokens.ts                 Precedent for module-level storage accessors that a non-hook fetcher can call
apps/pwa/src/libs/api/api.util.fetcher.ts                         Where Authorization is attached; the same place the new header goes
apps/pwa/src/libs/api/api.util.stream-fetcher.ts                  The only other call site that talks to the API with a token
apps/pwa/src/components/auth/auth.context.provider.tsx            Owns profile load, the profileChecked gate, and localStorage-backed selection
apps/pwa/src/components/dashboard/dashboard.component.menu-items.tsx:39-64  The control being replaced
apps/pwa/src/app/[locale]/dashboard/agency/agency.api.ts:16       MY_AGENCY_KEY — an example of the bare-URL SWR keys this change must purge
apps/pwa/src/app/[locale]/dashboard/agency/instagram/instagram.component.connection-card.tsx  Precedent for react-toastify usage
```

**Task-specific invariants.**

- **`selectedRole` keeps gating navigation and must not learn about agencies.** The sidebar
  filter in `menu-items.tsx` and `hasRole`/`hasAnyRole` stay platform-only. An agency role
  that could gate navigation would hand the owner of any agency whatever a platform role
  unlocks — the reason stated in `auth.constants.roles.ts` and `e4-agency-shell.md` §2.8.
  Choosing an agency must not touch `selectedRole`; choosing a role must not clear the agency.
- Only memberships with `invitationStatus === 'accepted'` are selectable. `AgencyContextGuard`
  accepts nothing else, so offering a pending invitation produces a `404` when chosen.
- The selected id must be written to storage **before** the first agency-scoped request fires,
  or the dashboard's first paint hits the 400 this feature exists to remove.
- The header value is only ever an id the profile says the user holds. It is never typed,
  never from a query string, and never guessed.

## 1. Outcome

A user who belongs to more than one agency can open the nav control, see the agencies they
belong to, pick one, and have the whole panel — tours, planner, settings, Instagram — act on
that agency. A user who belongs to exactly one sees its name in the nav and no chooser. Today
the first user cannot use the panel at all and the second is never told which agency they are
in.

## 2. Evidence and reason

`[OBSERVED]` With no `X-Agency-Id`, `AgencyContextGuard` (`agency-context.guard.ts:64`) throws
`400 «آژانس موردنظر را انتخاب کنید.»` for any caller with two or more accepted memberships —
on all seven `@AgencyScoped` controllers. The product prints an instruction its own UI cannot
obey.

`[OBSERVED]` The backend half already works, verified against the running API:
`x-agency-id: 4` → agency 4; `x-agency-id: 999` → `404 «آژانس یافت نشد.»`.

`[OBSERVED]` Rendered `/dashboard` as the dev admin: the nav control reads
`+۹۸۹۳۵۸۸۸۳۵۸۵ / مدیر` while the page beside it renders agency "deno"'s name, status and
website. The tenant appears nowhere in the shell.

`[OBSERVED]` For an agency user the only platform role row is `user`, so the existing control
shows «کاربر» with a single option — a swap affordance that swaps nothing. The dev admin
account has one platform row too (`admin`).

`[OBSERVED]` SWR keys are bare URLs (`'/agencies/me'`, tours, planner). Switching without
purging renders one agency's data under another's name — silent, and only noticed after
someone acts on it.

`[OBSERVED]` in the rendered DOM, the current trigger is
`<div id="headlessui-menu-button-…" aria-haspopup="menu" aria-expanded="false">` — no `role`,
no `tabindex`, no accessible name — with a nameless `<button>` (the swap icon) nested inside
it. The control cannot be reached or operated by keyboard, so without this fix the tenant
choice would ship unreachable.

## 3. Decided behavior

### Selection state

Add `components/agency/agency.utils.selection.ts` (module-level, mirroring
`auth.utils.tokens.ts`): `getSelectedAgencyId()`, `setSelectedAgencyId(id)`,
`clearSelectedAgencyId()`, backed by localStorage key `selected-agency`. Module-level and not
React state, because `fetcher` is not a hook.

`AuthProvider` resolves the selection inside the same effect that sets `profileChecked`, from
data it already has — profile role rows carry the agency id, so no request is awaited:

```
memberships = roles.filter(r => r.agency && r.invitationStatus === 'accepted')
ids         = memberships.map(r => r.agency).sort((a, b) => a - b)
stored      = getSelectedAgencyId()
next        = ids.includes(stored) ? stored : (ids[0] ?? null)
```

Persist and expose `next` before flipping `profileChecked`. When `stored` was set but is no
longer in `ids`, the user has been removed from that agency: fall back as above and show one
`toast.info(t('agencyAccessRemoved'))`. `logout()` clears the key alongside `selected-role`.

Expose `selectedAgencyId`, `agencyMemberships` (the accepted role rows) and `switchAgency(id)`
from the auth context.

### The header

`fetcher` and `streamFetcher` attach `X-Agency-Id: <id>` whenever `getSelectedAgencyId()`
returns a value, in the same place each attaches `Authorization`. Send it on every API call;
routes without `AgencyContextGuard` ignore it. Both files, and only those two — `refreshTokens`
and the i18n settings fetch are the only other `fetch` calls in the app and neither is
agency-scoped.

### Switching

`switchAgency(id)` does, in this order:

1. `setSelectedAgencyId(id)` and update context state — storage first, so anything that
   refetches already uses the new header;
2. purge every SWR key: `mutate(() => true, undefined, { revalidate: false })` from
   `useSWRConfig()`;
3. `router.push('/dashboard')` using `@/i18n/i18n.navigation`.

Landing on `/dashboard` is the approved behavior: a route like `/dashboard/my-tours/123` points
at a row the new agency cannot see, and `getOwnOrThrow` would 404 it.

### The control

Replace the `Dropdown` usage in `menu-items.tsx` with
`components/dashboard/dashboard.component.context-switcher.tsx`, built on `Menu` /
`MenuButton` / `MenuItems` / `MenuItem` plus `MenuSection`, `MenuHeading` and `MenuSeparator`
— all exported by the installed `@headlessui/react@2.2.10`, which gives the grouped menu its
`role="group"` and `aria-labelledby` without hand-rolled ARIA. The shared `Dropdown` cannot
express sections, a checked state, or two-line items, and widening its API for one consumer
would degrade the form dropdowns that use it.

**Trigger** — a real `<button type="button">` (never `as="div"`), with `aria-label` =
`switchContext` when anything is switchable and `accountMenu` when nothing is. It keeps today's
visual: avatar tile, phone number in `dir="ltr"`, a second line, and the swap glyph — now a
decorative `<span aria-hidden="true">`, not a nested button. Second line:

- the selected agency's name when the user holds any membership;
- otherwise the platform role label, as today.

Truncate long names; widen today's `max-w-28` enough that a realistic agency name is readable
at the 288px sidebar width.

**Menu** — a section per axis, rendered only when that axis has **two or more** options, so a
user with nothing to switch gets no chooser and no swap glyph:

- `sectionRole` — the active platform roles, as today.
- `sectionAgency` — one entry per accepted membership: agency name, and beneath it the role
  label from the existing `dashboard.roles.*` keys (`agency_owner` → «مالک آژانس»). Names come
  from `GET /agencies/memberships` via a `useMyAgencyMemberships()` SWR hook; until it
  resolves, fall back to the role label alone so the menu is never empty or blocked on it.
  Mark a `suspended` agency with the existing `agencyStatusMeta.suspended` label.

The current entry in each section carries a check glyph and `aria-current="true"`.

### Copy

`fa.json` first, then `en.json`, under `dashboard.shell`:

| Key | fa | en |
|---|---|---|
| `switchContext` | تغییر نقش یا آژانس | Switch role or agency |
| `accountMenu` | حساب کاربری | Account |
| `sectionRole` | نقش | Role |
| `sectionAgency` | آژانس | Agency |
| `agencyAccessRemoved` | دسترسی شما به آژانس قبلی برقرار نیست. | You no longer have access to the previous agency. |

Remove `dashboard.shell.selectRole` once the `Dropdown` placeholder that used it is gone.

## 4. Scope

**In:**

- `components/agency/agency.utils.selection.ts`.
- `X-Agency-Id` in `api.util.fetcher.ts` and `api.util.stream-fetcher.ts`.
- Selection resolution, `switchAgency`, revoked-membership fallback and logout cleanup in
  `auth.context.provider.tsx`.
- `useMyAgencyMemberships()` SWR hook against `GET /agencies/memberships`.
- `dashboard.component.context-switcher.tsx` and its adoption in `menu-items.tsx`.
- The five `dashboard.shell` keys above in `fa.json` then `en.json`, and the `selectRole`
  removal.

**Out:**

| Deferred | Why it stays out |
|---|---|
| The shared `Dropdown` trigger fix | `dropdown-trigger-accessibility.md` owns it; this brief stops using `Dropdown` here, leaving the notifications filter as that brief's only consumer |
| Putting the agency id into SWR keys | The global purge is the smaller change that closes the same hole; keying every hook is a wide refactor with no additional user-visible effect |
| Staying on the current route after a switch | Decided against — detail routes would 404 under the new agency |
| Creating or leaving an agency from this menu | Those acts have their own surfaces under `/dashboard/agency` |
| An "all agencies" combined view | The API is scoped to one agency per request; there is no such capability to expose |
| Changing `AgencyContextGuard` or the 400 | The contract is correct; this brief is the panel answering it |

## 5. Decisions and blockers

None — this brief is decision-complete. The three open questions were answered on 2026-08-18:
one merged control with role/agency sections; a switch lands on `/dashboard`; the trigger's
accessibility is fixed here rather than deferred.

## 6. Verification bar

Use the devcontainer login flow in `AGENTS.md`. To exercise multi-membership, invite a second
existing dev phone into a second agency through `/dashboard/agency/members` and accept it by
logging in as that number — do not invent a phone number, and remove any row you create.

- **Single membership:** the nav control's second line shows the agency name, and no swap
  glyph or menu section is rendered.
- **Two memberships:** the menu shows an «آژانس» section with both names; `/dashboard` loads
  with data, i.e. no `400 «آژانس موردنظر را انتخاب کنید.»` anywhere in the network log.
- **Header on first paint:** with `selected-agency` absent from localStorage, a hard reload of
  `/dashboard` sends `X-Agency-Id` on the very first `/agencies/me` request — check the
  request headers, not just the rendered result.
- **Switch:** from agency A's `/dashboard/my-tours`, switch to B → the URL becomes
  `/dashboard`, the control shows B's name, and the tour list subsequently fetched contains no
  row from A. Re-entering `/dashboard/my-tours` shows B's tours only.
- **Revoked membership:** clear the row for the selected agency, reload → the toast appears
  once, the control falls back to a remaining agency, and the panel loads.
- **Keyboard:** `Tab` reaches the trigger, `Enter` opens the menu, arrow keys move between
  entries, `Enter` selects, `Escape` closes. The accessibility snapshot shows the trigger as a
  named `button`, not a `generic`.
- **Admin regression:** an account with `admin` plus a membership still sees the
  administration group in the sidebar after choosing an agency — selecting an agency must not
  alter `selectedRole` or the visible routes.
- Rendered in both `fa` (RTL) and `en` (LTR), at the 288px sidebar and in the mobile drawer,
  with a long agency name.
- `pnpm --filter pwa lint` passes.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | `docs/engine/e4-agency-shell.md` §2.8 — replace the sentence stating that agency selection remains a frontend integration task, and note that the switcher carries both axes with separate state; remove the §6 "Select among multiple agency memberships" row |
| Milestone status, blocker, or next step | none |
| Product scope, priority, or gate | none |
