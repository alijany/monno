# Task — Make the in-app notification the record, with SMS as an escalation

**Written:** 2026-08-18 · **Backlog:** none — `docs/engine/notifications.md`, "The distinction the current build is missing" and "The model"
**Depends on:** nothing
**Source:** Approved notification UX/product pass, 2026-08-18 (`docs/engine/notifications.md`)

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns its queue
status. A `ready` brief is decision-complete; unresolved choices make it `blocked`.

## 0. Working set

**Read:** `apps/core-api/AGENTS.md`; `docs/engine/notifications.md` (sections "The
distinction the current build is missing", "The model", "Channels"); the notification
module — `notification.constants.ts`, `notification.entity.ts`,
`services/notification.service.ts`, `services/notification-dispatcher.service.ts`,
`services/notification-delivery.service.ts`, `channels/`, `notification.module.ts`;
`agency/agency.member.service.ts`; `publishing/publishing.processor.ts`.
**Do not read:** `apps/pwa/`, `docs/crawler/`, the extraction modules.
`src/notification/README.md` documents an aspirational template/batch API that does not
exist in the code — do not treat it as the contract.

**Files and precedents.**

```text
apps/core-api/src/notification/channels/sms-notification.channel.ts       Closest precedent for the channel you add: extends BaseNotificationChannel, canHandle + send
apps/core-api/src/notification/services/notification-dispatcher.service.ts Where the new path belongs; handleDirectRequest already creates rows and emits delivery
apps/core-api/src/notification/services/notification.service.ts:52         sendToUser — the API being superseded for user-facing events
apps/core-api/src/agency/agency.member.service.ts:361                      private notify() — the try/catch discipline to preserve and centralize
apps/core-api/src/publishing/publishing.processor.ts:196                   findOwner + notify, and the comment explaining why publish failure is owner-only
apps/core-api/src/agency/agency.module.ts:44                               Already imports NotificationModule one-way; the new provider lives on this side of that edge
```

**Task-specific invariants.**

- **`SYSTEM` has no channel today.** `NotificationDeliveryService` maps channels by type and
  throws `No suitable channel found for notification type: system`, which marks the row
  `failed`. A `SYSTEM` row created without the channel added below is a broken row.
- The in-app record must survive a failed SMS. They are two rows; nothing may make the
  `SYSTEM` row conditional on the SMS row's outcome.
- `autoDetectChannels` semantics stay exactly as they are for `sendToAdmins` and
  `sendToLog`. This brief adds a path; it does not reinterpret the existing ones.
- `AgencyModule` → `NotificationModule` is a one-way edge (see the comment at
  `agency.module.ts:44`). Nothing under `notification/` may learn what an agency is.
- Migrations auto-generate and run on dev restart (`apps/core-api/AGENTS.md`); do not
  hand-write one.

## 1. Outcome

Every event the platform already notifies about produces a durable in-app notification
that names its event type and links to the screen where the user acts on it — with SMS
sent in addition, not instead. Today an agency member's notification centre is the SMS
ledger: an invitation is a row of `type: sms` with an empty `link`, and clicking it leads
back to the same sentence.

## 2. Evidence and reason

`[OBSERVED]` Every notification row in the dev database is an SMS:

```
 type | category | status | is_read | count
------+----------+--------+---------+-------
 sms  | general  | sent   | f       |     3
 sms  | general  | sent   | t       |     1
```

`[OBSERVED]` `link` is empty on all four rows, and no call site can set it:
`sendToUser`'s options are `{ priority, metadata, smsMessage, preferredChannels }` —
`link` is absent, though `BaseNotificationRequest` carries it and both frontend surfaces
render it.

`[OBSERVED]` The cause is `sendToUser` → `autoDetectChannels: true` →
`UserResolverService.getAvailableChannels`, which returns `SMS` for any user with a phone.
Every user signs in by phone, so no user-facing notification has ever been written as
`SYSTEM`, and the in-app record exists only as a byproduct of persisting the SMS attempt.

`[OBSERVED]` All three existing call sites duplicate the same defensive wrapper
(`agency.member.service.ts:361`, `publishing.processor.ts:207`) — correct behavior worth
keeping, in one place rather than three.

## 3. Decided behavior

**Typed events.** Add to `notification.constants.ts`:

```ts
export enum NotificationEvent {
  AGENCY_INVITATION = 'agency_invitation',
  AGENCY_OWNERSHIP_TRANSFERRED = 'agency_ownership_transferred',
  SCHEDULED_POST_FAILED = 'scheduled_post_failed',
}
```

Add a nullable `event?: NotificationEvent` enum column to `NotificationEntity`, and expose
it on the existing notification read responses. Existing rows keep `null`. The frontend
derives icon, label and urgency from this field; it must never parse the message.

**A system channel.** Add `channels/system-notification.channel.ts` following
`sms-notification.channel.ts`: `canHandle` is `notification.type === SYSTEM`, and `send`
is a no-op — for an in-app notification the persisted row *is* the delivery. Register it
in `notification.module.ts` and in `NotificationDeliveryService`'s constructor list so the
row lands `sent` through the existing pipeline instead of `failed`.

**One event, one or two rows.** Add `NotificationService.sendEvent(request)` with

```ts
{ userId, event, message, link, escalate?: boolean, smsMessage?, priority?, metadata? }
```

routed through a new dispatcher handler that:

1. always creates one `SYSTEM` row carrying `event`, `link`, `message`, `priority`,
   `metadata`, and emits it for delivery;
2. when `escalate` is true and the user has a phone, additionally creates one `SMS` row
   with `smsMessage ?? message` and emits it;
3. returns both, and never lets the SMS half's failure prevent or undo step 1.

Reuse `createNotification`/`emitForDelivery`; do not re-implement persistence.

**One agency-side entry point.** Add `src/agency/agency.notifier.ts`, provided and
exported by `AgencyModule`:

- `notifyUser(user, event, { message, link, escalate, smsMessage?, metadata? })`
- `notifyOwner(agencyId, …)` — via `AgencyMemberService.findOwner`; no-op with a warning
  when there is no owner, as `publishing.processor` already does;
- `notifyMembers(agencyId, …)` — via `AgencyMemberService.listMembers`, **accepted
  memberships only**, one notification per member.

It owns the try/catch that keeps a notification failure from surfacing as a failure of the
action being reported, and logs at `warn` with the user and event. Call sites stop wrapping.

**Migrate the three existing call sites** onto it, with links and escalation:

| Call site | Event | Recipients | Link | SMS |
|---|---|---|---|---|
| `agency.member.service.invite` | `AGENCY_INVITATION` | invitee | `/dashboard` | yes |
| `agency.member.service.transferOwnership` | `AGENCY_OWNERSHIP_TRANSFERRED` | new owner | `/dashboard/agency/members` | yes |
| `publishing.processor.fail` | `SCHEDULED_POST_FAILED` | owner | `/dashboard/planner` | yes |

Message text stays exactly as it is today; this brief changes plumbing, not copy. Remove
the now-duplicated `private notify()` in `agency.member.service.ts`. `sendToUser` stays for
any non-event caller but must have no remaining user-facing event caller.

## 4. Scope

**In:**

- `NotificationEvent` enum; `event` column on `NotificationEntity` + read response.
- `SystemNotificationChannel`, registered in the module and the delivery service.
- `NotificationService.sendEvent` + its dispatcher handler.
- `AgencyNotifier` in `src/agency/`, exported by `AgencyModule`.
- The three call-site migrations above; deletion of the duplicated `notify` helper.

**Out:**

| Deferred | Why it stays out |
|---|---|
| The four missing agency events | `agency-lifecycle-notifications.md` owns them and depends on this brief's `AgencyNotifier` |
| Any pwa change | `notification-centre-rebuild.md` owns every frontend edit |
| Wiring `NotificationPreferenceService` into delivery | Decided against for MVP (`engine/notifications.md`, "Channels"); the screen is being removed, not honoured |
| Reworking `category`, or filtering/badging on it | It carries no information; leave the column alone and stop using it as a product axis |
| Telegram, email or push delivery | Two are stubs, one has no connect flow |
| Rewriting `src/notification/README.md` | It documents an API that does not exist; out of this brief's scope, noted in §7 |

## 5. Decisions and blockers

None — this brief is decision-complete.

## 6. Verification bar

Against the running dev API (`pnpm dev:back`), signed in as the dev admin:

- Inviting a user to an agency produces **two** rows for that user: one
  `type=system, event=agency_invitation, link=/dashboard, status=sent`, and one `type=sms`.
  Confirm with
  `select type, event, link, status from notification_entity order by id desc limit 4;`
  — a `system` row landing `failed` means the channel is not registered.
- `GET /api/v1/notifications` as that user returns the `system` row with `event` and `link`
  populated in the body.
- `GET /api/v1/notifications/unread-count` increases by one, not two, per invitation
  — the in-app record is the notification; the SMS is not a second one in the bell.

  *If the count includes both rows, the SMS row must be excluded from the in-app read
  surfaces; make `unread-count` and the list query count `SYSTEM` rows only.*
- With SMS delivery forced to throw, the invitation still returns `201`, the `system` row
  is still `sent`, and a `warn` line names the user and event.
- Regression: `sendToAdmins` and `sendToLog` behave as before — an admin notification still
  fans out over auto-detected channels.
- `pnpm --filter core-api lint` passes and the auto-generated migration applies on restart.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | `docs/engine/notifications.md` — move the shipped items out of "Build status"; correct "The model" only if the implemented shape differs |
| Milestone status, blocker, or next step | none |
| Product scope, priority, or gate | none |

`apps/core-api/src/notification/README.md` describes templates, batching and a channel set
the module does not implement. Correcting it is not this brief's scope; if it is touched,
delete the unbuilt sections rather than expanding them.
