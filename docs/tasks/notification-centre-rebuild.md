# Task — Show agencies what happened, not how it was delivered

**Written:** 2026-08-18 · **Backlog:** none — `docs/engine/notifications.md`, "The in-app surfaces" and "Channels"
**Depends on:** `notification-in-app-record.md` (supplies `event` and a populated `link` on the API response)
**Source:** Approved notification UX/product pass, 2026-08-18 (`docs/engine/notifications.md`)

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns its queue
status. A `ready` brief is decision-complete; unresolved choices make it `blocked`.

## 0. Working set

**Read:** `apps/pwa/AGENTS.md`; `docs/engine/notifications.md` ("The in-app surfaces",
"Channels"); `app/[locale]/dashboard/notifications/` (page, api, types, `preferences/`);
`components/dashboard/dashboard.component.notification-dropdown.tsx`.
**Do not read:** `apps/core-api/`, the engine doc's model sections. The API contract this
consumes is settled by the brief it depends on.

**Files and precedents.**

```text
apps/pwa/src/app/[locale]/dashboard/my-tours/my-tours.format.ts:97          Precedent for relative time: format.relativeTime(date, now)
apps/pwa/src/app/[locale]/dashboard/my-tours/my-tours.component.card.tsx    Precedent for a scannable row built from Tabler icons + tokens
apps/pwa/src/components/dashboard/dashboard.component.notification-dropdown.tsx:56  The team's own decision, already written down: emoji are not interface icons
apps/pwa/src/app/[locale]/dashboard/notifications/page.tsx                  The page being rebuilt
apps/pwa/src/app/[locale]/dashboard/notifications/notifications.api.ts      SWR hooks and cache-key helper to keep; preference calls to delete
```

**Task-specific invariants.**

- The dropdown currently imports `Link` from `next/link`. Localized UI uses
  `@/i18n/i18n.navigation` (`AGENTS.md`, cross-cutting invariants) — fix it while you are
  in the file.
- `fa.json` is the type source: add and remove keys there first, then mirror in `en.json`.
- Dates: next-intl formatters only. No `toLocaleString('fa-IR')`.
- The list's `text` filter matches the message body server-side and nothing else; the
  placeholder must stop claiming status and category.
- Deleting the preferences screen removes no navigation entry — `route-groups.tsx` only
  registers `/dashboard/notifications`. Its sole entry point is the header link on that
  page.

## 1. Outcome

An agency owner or member opens the bell, sees what happened to their agency in their own
terms, and clicks straight through to the screen where they act on it. Today both surfaces
present the *delivery*: the list spends two of its three columns on «کانال: پیامک» and
«وضعیت: ارسال‌شده», every row wears the same «عمومی» badge, and every click leads back to
the list.

## 2. Evidence and reason

`[OBSERVED]` Rendered at `/fa/dashboard/notifications` as an agency member of agency
`deno`: the two rows read «مالکیت آژانس «deno» به شما منتقل شد» and the invitation
sentence; beside each, «کانال · پیامک», «۲۳ مرداد ۱۴۰۵ · ۲۰:۲۵» and a green
«ارسال‌شده» pill. The agency has no use for any of the three, and the pill is the most
visually prominent element in the row.

`[OBSERVED]` Every row carries the badge «عمومی» because every row in the database is
`category=general`. The category filter therefore partitions nothing, and the header count
«۲ جدید» is computed client-side from the current page (`categoryFilteredItems.filter(!isRead)`)
while the bell badge uses `/notifications/unread-count` — two numbers for one concept,
which diverge past ten rows.

`[OBSERVED]` The mark-as-read control is a `<button>` with a `title` and **no children**:
it renders as a bare dark circle with no icon and no accessible name.

`[OBSERVED]` The list uses emoji (📱, 🔔) while the dropdown uses Tabler icons under a
comment stating that emoji "render per-platform, carry no stroke or size contract, and are
not interface icons". The same feature disagrees with itself across two surfaces.

`[OBSERVED]` The preferences screen renders ten toggles across two categories and four
channels. None are consulted by the backend (`isNotificationEnabled` has no caller), the
email channel is a stub with no email field on the user at all, and Telegram needs a
`chatId` that is null for every user with no way to set one.

## 3. Decided behavior

**One shared presentation map.** Add `notifications.presentation.tsx` in the notifications
domain folder, exporting for each `NotificationEvent` a Tabler icon and a translation key;
both surfaces import it. Unknown or `null` events fall back to `IconBell` and the message
alone — old rows must render, not crash.

| Event | Icon |
|---|---|
| `agency_invitation` | `IconUserPlus` |
| `agency_ownership_transferred` | `IconKey` |
| `agency_activated` | `IconCircleCheck` |
| `agency_suspended` | `IconBan` |
| `scheduled_post_failed` | `IconAlertTriangle` |
| `website_review_decided` | `IconWorld` |
| `tours_imported` | `IconDownload` |

**The list row** becomes: event icon, the message as the primary line linked to
`notification.link`, relative time, and the unread affordance. Delete the channel column,
the status column, `StatusPill`, `getNotificationIcon`, the category badge and
`getCategoryText`. Keep the row's read/unread visual weight, which already works.

**The header** uses `useUnreadCount()` for its count, so the page and the bell always
agree. Delete the client-side `categoryFilteredItems` filter — it silently filtered the
current page only, which also made the result count and pagination disagree.

**The filter** becomes two chips, «همه» / «خوانده‌نشده», driving the API's existing
`isRead` parameter (page resets to 0 on change). This replaces the category `Dropdown`
entirely: unread-only is a distinction the data actually supports and the one a user
wants. Plain buttons — do not reintroduce the shared `Dropdown` atom here.

**The search placeholder** stops promising status and category: «جستجو در متن اعلان‌ها» /
"Search notification text".

**The mark-as-read control** gets a visible icon (`IconCheck` when read, an empty circle
when unread) and an `aria-label` from the existing `markRead`/`markUnread` keys, replacing
the `title`-only empty button.

**The dropdown** keeps its shape — unread only, newest first, badge from `unread-count` —
and changes in four ways: `Link` from `@/i18n/i18n.navigation`; the shared event icon
instead of `getCategoryIcon`; relative time; and the duplicated footer "view all" removed,
keeping the header link.

**Times** are relative (`format.relativeTime(date, now)`), following
`my-tours.format.ts`. A notification list answers "is this new?"; an absolute Jalali
timestamp makes the reader work that out.

**The preferences screen is deleted**: the `preferences/` route folder, the
`useNotificationPreferences` and `updateNotificationPreference` functions, the
`NotificationPreference` / `UpdateNotificationPreferenceDto` types, and the
`preferencesLink` button in the page header. Leave the backend endpoints alone — this
brief removes a UI that controls nothing, not an API.

**Translations** (`fa.json` first, then `en.json`): add an `events.*` label per event and
the two filter-chip labels; delete `preferences`, `channels`, `statuses`, `categories`,
`allCategories`, `channel`, `preferencesLink`, `columns.channelAndTime` and
`columns.status`.

## 4. Scope

**In:**

- `notifications.presentation.tsx`; `event` added to `NotificationResponse`.
- Rebuilt `notifications/page.tsx` row, header, filter and search copy.
- Updated `dashboard.component.notification-dropdown.tsx`.
- Deletion of `preferences/`, its API functions and types, and the header link.
- `fa.json` then `en.json` key add/remove.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Any core-api change | The two backend briefs own the contract and the events |
| Removing `category` or `status` from the API | Still used by admin/log paths; this brief stops *displaying* them |
| A dashboard "unread" surface outside the bell | Not asked for; the bell is the entry point |
| Real-time push or polling of the unread count | SWR revalidation is sufficient at MVP volume |
| Restyling `DataView`, `Pagination` or the shared `Dropdown` atom | `dropdown-trigger-accessibility.md` owns the atom |

## 5. Decisions and blockers

None — this brief is decision-complete.

## 6. Verification bar

Rendered via the Playwright MCP server at `http://127.0.0.1/`, signed in as an agency
member (not an admin), in both `fa` and `en`, at desktop and 390px:

- A row for each seeded event shows its own icon; two different events never render the
  same glyph. No emoji appears anywhere in either surface.
- No row shows a delivery channel or a delivery status; searching the rendered page for
  «پیامک» or «ارسال‌شده» finds nothing.
- Clicking a row navigates to that notification's `link` (e.g. a publish failure lands on
  `/fa/dashboard/planner`), and the row becomes read.
- The header count and the bell badge show the same number, before and after
  «همه خوانده شده».
- The «خوانده‌نشده» chip re-queries the API with `isRead=false` and resets to page 1;
  the total and the pagination agree with what is listed.
- `Tab` reaches the mark-as-read control and a screen reader announces it — it is no longer
  an unlabeled empty button.
- `/fa/dashboard/notifications/preferences` returns the app's 404, and no link to it
  remains in the page header.
- A row whose `event` is `null` still renders with the fallback icon and its message.
- RTL: in `fa`, the icon leads the row and the relative time does not break onto its own
  line at 390px; mixed «deno» inside a Persian sentence renders in the intended order.
- `pnpm --filter pwa lint` passes; inspect its diff, since it may auto-fix.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | `docs/engine/notifications.md` "Build status", and "The in-app surfaces" only if the shipped surfaces differ from what it describes |
| Milestone status, blocker, or next step | none |
| Product scope, priority, or gate | none |

`docs/engine/e4-agency-shell.md` §3 describes the sidebar groups; «حساب» keeps both its
entries, so it needs no edit unless you change navigation.
