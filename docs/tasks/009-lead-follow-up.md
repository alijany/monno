# Task — Keep lead follow-up and agency-recorded outcomes visible

**Written:** 2026-10-01 · **Product backlog:** E3-2 / E3-3 / E3-6 (`docs/product/mvp.md`)
**Depends on:** `007-lead-workspace.md`
**Revised:** 2026-10-30 — follow-up is part of the no-Instagram launch.
**Source:** Founder learning-phase direction, 2026-10-01 and approved 2026-10-30 revision;
`docs/product/mvp.md` §2.

## 0. Working set

**Read:** both app guides; PWA shared/dashboard design contracts; engine §2026-10 learning
phase, Activity and follow-up; `docs/engine/notifications.md`, notification events and
recipient rules; landed manual lead APIs and activity service.
**Do not read:** AI qualification, full CRM pipelines, payment/billing or extra connectors.

**Files and precedents.**

```text
apps/core-api/src/lead/                                      landed record/activity/ownership domain
apps/core-api/src/agency/agency.notifier.ts                   recipient resolution
apps/core-api/src/notification/notification.constants.ts     existing LEAD_ASSIGNED name; verify its use
apps/core-api/src/notification/services/notification.service.ts  in-app typed notification path
apps/pwa/src/app/[locale]/dashboard/leads/                   list/detail and activity presentation
apps/pwa/src/app/[locale]/dashboard/notifications/           localized event mapping
apps/pwa/src/app/[locale]/dashboard/planner/                 viewer-local datetime selection precedent
```

**Task-specific invariants.**

- An open/closed lifecycle is work tracking, not lead quality. Outcomes are optional
  agency-authored reports, not proof of a sale or a prescribed funnel.
- A scheduled follow-up is internal work; it never sends to the customer, reopens a
  messaging window or promises background reminders.
- Closing/reopening and completing/rescheduling a next action must be distinguishable in
  history; repeatedly closing one lead does not create multiple leads.

## 1. Outcome

Staff can see which leads need their next action, record that work, and close/reopen
matters with outcomes in their own words. Reassigned work reaches its new owner without
introducing departments, sales stages or compulsory travel data.

## 2. Evidence and reason

The founder wants to observe actual handling rather than prescribe qualification. The
existing inbox's needs-reply filter only describes message timing; it cannot represent a
phone follow-up tomorrow or an outcome reported outside Instagram. None of this work
requires a conversation, Instagram capture, Meta approval or an active connector. The notification
system already separates durable in-app records from optional off-platform deliveries.

## 3. Decided behavior

- Add one optional next action per lead: text, optional due time, and complete/reschedule/
  clear commands. Setting a date requires meaningful action text; a text-only action is
  allowed. Clearing is not completing. Replace/reschedule atomically and keep the prior
  event, without keeping obsolete note bodies in analytics payloads.
- Extend list filters to open/closed and next-action views: all, due today, overdue,
  no next action. Date boundaries follow the viewer timezone; display selected filters.
  Keep ownership filters and expose unassigned/unavailable-owner work independently.
- Close with an optional free-text outcome label/note; suggest only this agency's prior
  labels and ship no sales or quality presets. Reopen reversibly. Closing cancels any
  remaining next action with a distinct event; reopening leaves it unset.
- Record typed activity for next-action creation/change/completion/clear/cancellation,
  closure and reopen. One response, note edit or outcome entry does not imply unrelated
  actions completed. A current outcome may be corrected without inventing another close.
  Close events preserve the outcome label and has-note boolean at that time, not the
  note body; due-action events retain action identity and scheduled time. Reports must
  be able to distinguish subsequent corrections from the original recorded outcome.
- Notify another accepted member when responsibility is explicitly transferred to them,
  once per actual change, in-app only. Self-assignment and no-op/retry produce no alert.
  Use the existing notifier and a typed/localized event linking to the lead; do not
  introduce email/SMS escalation or background due reminders.
- Apply these actions to manual leads and, when `021-traveler-tour-requests.md` lands,
  accepted public-request leads through the same lifecycle. Submitted/rejected requests
  are not leads and do not appear in this follow-up list. No acceptance action is added here.
- Extend lead erasure to next-action/outcome text and new notification metadata; the
  later connected-capture brief composes this coverage with participant erasure.
  Erased records and their titles must not leak through the bell or notification history.

## 4. Scope

**In:**

- Next-action and lifecycle API/UI, relevant activity events, reassignment notification,
  list views, correction/reopen behavior and removal coverage.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Custom sales pipelines, stage automation, lead scoring | Would prescribe a process before learning |
| Automatic outreach or reminder jobs | This slice makes work visible in the panel |
| Task delegation separate from lead ownership | One current lead owner is the approved responsibility model |
| Sales verification or qualification counters | Outcome labels remain agency-reported |

## 5. Decisions and blockers

`007-lead-workspace.md` must land with its agency list/detail/activity/ownership contract.
Product choices are resolved. `008-instagram-lead-capture.md`, Meta review and Instagram
production activation are not prerequisites for manual follow-up.

## 6. Verification bar

- With Instagram disabled, a manual lead supports a text-only or dated next action.
  Completing, clearing and rescheduling produce distinct persisted outcomes; retries do
  not double-count work. A changed action cannot be completed by a stale conflicting edit.
- Due-today/overdue boundaries work across the viewer's midnight and localization; a
  closed lead is never listed as overdue. A lead without a date is not inferred overdue.
- Close/reopen retains history, cancels the pending action, and does not restore it or
  imply a sale. Closing without an outcome is allowed and remains visibly unknown.
- A reassignment to a colleague yields one readable in-app alert in fa/en; self-claims,
  repeated requests and rejected assignments yield none and no email/SMS delivery.
- No Instagram account, connection read or outbound call is needed to record follow-up.
  Once public-request leads exist, they use the same actions without creating duplicate
  request/lead records. Erasure clears outcome/action/notification content.
- Render the list/detail action flow at 390px/fa and 1280px/en, checking corresponding
  APIs. Target domain tests at transitions, dates, retry safety and notification recipients.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Follow-up/lifecycle contract changes | Engine §2026-10 learning phase |
| Assignment notification becomes available | `docs/engine/notifications.md` What is notified / Deliberately not notified |
| Follow-up becomes available | `docs/e2-state.md` E2-M4 / What exists |
| The workflow gains scope beyond neutral tracking | `docs/product/mvp.md` §2 / E3-3 |
