# Task — Tell an agency when its access, its website decision, or its first import changes

**Written:** 2026-08-18 · **Backlog:** none — `docs/engine/notifications.md`, "What is notified"
**Depends on:** `notification-in-app-record.md` (supplies `AgencyNotifier`, `sendEvent`, and the `event` column)
**Source:** Approved notification UX/product pass, 2026-08-18 (`docs/engine/notifications.md`)

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns its queue
status. A `ready` brief is decision-complete; unresolved choices make it `blocked`.

## 0. Working set

**Read:** `apps/core-api/AGENTS.md`; `docs/engine/notifications.md` ("What is notified",
"Deliberately not notified"); `agency/agency.service.ts` (`changeStatus`,
`reviewWebsiteChannel`); `agency/agency.notifier.ts` and `agency/agency.member.service.ts`;
`tour/tour.sink.ts` (`consume`); `docs/engine/e4-agency-shell.md` §2.10 for what a
suspension actually stops.
**Do not read:** `apps/pwa/`, the crawler engine internals, the extraction DSL. You are
adding four call sites, not changing how any of these features work.

**Files and precedents.**

```text
apps/core-api/src/agency/agency.notifier.ts        The only way this brief sends anything; notifyMembers/notifyOwner already exist
apps/core-api/src/agency/agency.service.ts:180     changeStatus — records the decision and reason; stopAgencyCrawls shows where side effects belong
apps/core-api/src/agency/agency.service.ts:221     reviewWebsiteChannel — records decision + reviewNote, then stops a rejected address's crawl
apps/core-api/src/tour/tour.sink.ts:110            consume — resolves channel.agency and returns { created, updated, skipped }
apps/core-api/src/tour/tour.module.ts:39           TourModule already imports AgencyModule one-way, so AgencyNotifier is reachable
```

**Task-specific invariants.**

- **A notification is a side effect of a decision that already succeeded.** Send after the
  `flush`, never inside the transaction, and never let a send failure change the response.
  `AgencyNotifier` already owns that guarantee; do not add a second try/catch around it.
- Fan-out is accepted memberships only. A pending invitee is not yet a member.
- `changeStatus` is called on every operator decision, including re-recording the same
  status. Only a **transition** notifies.
- The suspension reason is already required and trimmed (`dto.reason.trim()`); include it
  in the message rather than sending a bare "your agency was suspended".
- `TourSink.consume` runs in the crawl worker for every scheduled run. Anything you add
  there must be cheap and must not throw into the ingestion path.

## 1. Outcome

An agency learns from the product that it has been activated, that it has been suspended
and why, what an operator decided about its website, and that its first tours have arrived
from that website. Today all four are silent: the agency's panel starts working, or stops
working, with no statement anywhere.

## 2. Evidence and reason

`[OBSERVED]` Only three events notify today — invitation, ownership transfer, publish
failure. `changeStatus` (`agency.service.ts:180-207`) records `status`, `statusReason`,
`statusChangedAt`, `statusChangedBy`, stops the crawl schedules, logs, and returns. Nothing
is sent.

`[OBSERVED]` Per `e4-agency-shell.md` §2.10, verified against the running dev API on
2026-08-18: a suspended agency's writes return `403` across agency, tour, planner and
Instagram routes, its tours 404 publicly, and queued crawl jobs are canceled. The reason
for all of it is recorded in `statusReason` and never reaches the agency — so the product's
own behavior is indistinguishable from it being broken.

`[HYPOTHESIS]` Activation is the event an agency is actively waiting for; without it they
either poll the panel or contact support. Not measured — no support-volume data exists.

`[OBSERVED]` `reviewWebsiteChannel` records `reviewNote` for a rejection and stops the
crawl of a rejected linked address. The note exists precisely so someone can act on it, and
currently nobody is told it was written.

## 3. Decided behavior

Add four events to `NotificationEvent`:

```ts
AGENCY_ACTIVATED = 'agency_activated',
AGENCY_SUSPENDED = 'agency_suspended',
WEBSITE_REVIEW_DECIDED = 'website_review_decided',
TOURS_IMPORTED = 'tours_imported',
```

| Event | Sent when | Recipients | Link | SMS |
|---|---|---|---|---|
| `AGENCY_ACTIVATED` | `changeStatus` transitions to `ACTIVE` from a different status | every accepted member | `/dashboard` | yes |
| `AGENCY_SUSPENDED` | `changeStatus` transitions to `SUSPENDED` from a different status | every accepted member | `/dashboard/agency` | yes |
| `WEBSITE_REVIEW_DECIDED` | `reviewWebsiteChannel` records `APPROVED` or `REJECTED` | agency owner | `/dashboard/agency/website` | no |
| `TOURS_IMPORTED` | `TourSink.consume` finishes a run that created tours for an agency that had none | agency owner | `/dashboard/my-tours` | no |

**Transition guard.** Capture `agency.status` before assignment in `changeStatus` and send
only when it differs from `dto.status`. A `PENDING → PENDING` or `ACTIVE → ACTIVE`
re-record sends nothing.

**First import only.** In `TourSink.consume`, before the item loop, count the agency's
existing tours (`this.tourRepository.count({ agency: channel.agency.id })`). After the
loop, notify only when that count was `0` and `result.created > 0`. Every later run is
silent — the recurring-import notification is explicitly out of scope and would be the
noisiest thing in the product. The notification is best-effort: a send failure must not
fail the crawl.

**Copy** (Persian, `fa` is the product's source language; these are backend strings and
follow the existing sentences in `agency.member.service.ts`):

| Event | Message |
|---|---|
| `AGENCY_ACTIVATED` | `آژانس «{name}» فعال شد. حالا می‌توانید تورها و تقویم انتشار را مدیریت کنید.` |
| `AGENCY_SUSPENDED` | `دسترسی آژانس «{name}» موقتاً متوقف شد. دلیل: {reason}` |
| `WEBSITE_REVIEW_DECIDED` — approved | `وب‌سایت آژانس «{name}» تأیید شد. به‌زودی تورهای سایت شما وارد پنل می‌شود.` |
| `WEBSITE_REVIEW_DECIDED` — rejected | `وب‌سایت آژانس «{name}» تأیید نشد.` + `دلیل: {note}` when a note was recorded |
| `TOURS_IMPORTED` | `{count} تور از وب‌سایت شما وارد پنل شد.` |

Keep the count as a plain number in the message; the frontend formats nothing it receives
from the API.

## 4. Scope

**In:**

- Four `NotificationEvent` members.
- `changeStatus`: previous-status capture and the two transition notifications.
- `reviewWebsiteChannel`: the owner notification for both decisions, note included on
  rejection.
- `TourSink.consume`: pre-count, and the first-import owner notification.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Any pwa change | `notification-centre-rebuild.md` owns the surfaces; these events render there without frontend work beyond the icon mapping it already adds |
| Notifying on every later import, or on crawl failures | Operator-owned; an agency's path for bad data is the discrepancy report (`e4-agency-shell.md` §6) |
| Publish-success notifications | Decided against — the calendar already shows it (`engine/notifications.md`, "Deliberately not notified") |
| Instagram token expiry/revocation | The refresh job does not exist yet; the notification ships with it |
| Member removed / role changed | Not MVP-essential; revisit on support evidence |
| Lead delivery (E3-2) | The lead entity is not built |

## 5. Decisions and blockers

None — this brief is decision-complete.

## 6. Verification bar

Against the running dev API, with agency `deno` (id 4) and its two accepted members:

- `PATCH /api/v1/agencies/4/status` to `suspended` with a reason creates one
  `event=agency_suspended` `system` row **per accepted member** (2 rows), each with
  `link=/dashboard/agency` and the reason inside `message`, plus one SMS row each.
- Repeating the same call with `suspended` again creates **no** new rows.
- Switching back to `active` creates one `agency_activated` row per member.
- A pending invitee receives nothing from either call.
- Recording a website rejection with a note creates exactly one `website_review_decided`
  row for the owner only, carrying the note, and **no** SMS row.
- A crawl run against an agency with zero tours that creates tours produces one
  `tours_imported` row for the owner; a second run of the same target produces none.
- With `AgencyNotifier` forced to throw, the status change still returns `200`, the crawl
  run still completes, and the failure appears only as a `warn`.
- `pnpm --filter core-api lint` passes.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | `docs/engine/notifications.md` "Build status" — move these events out of the not-yet-built list |
| Milestone status, blocker, or next step | none |
| Product scope, priority, or gate | none |
