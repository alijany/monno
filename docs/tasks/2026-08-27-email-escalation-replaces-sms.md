# Task — Escalate notifications by email when the recipient has one, instead of by SMS

**Written:** 2026-08-27 · **Product backlog:** none
**Depends on:** the mail transport and email template catalog — landed 2026-08-27
(`apps/core-api/src/mail/`, `src/libs/i18n/i18n.templates.email.ts`); its brief is closed
**Source:** Founder decision, 2026-08-27 email/Google authentication study — "email replaces SMS (cheaper)"

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns whether it
is queued or in the backlog. A `ready`/`decision-complete` brief has no unresolved choice;
unresolved choices make it `blocked`.

## 0. Working set

**Read:** `apps/core-api/AGENTS.md`; `docs/engine/notifications.md` in full — it owns the
model this brief changes; and the notification, i18n and mail files named below.
**Do not read:** the PWA notification surfaces (they present the in-app record, which this
brief does not touch), the auth module beyond the mail service it introduced, crawler code,
or `docs/archive/`.

**Files and precedents.**

```text
apps/core-api/src/notification/services/notification-dispatcher.service.ts
  handleEventRequest — the record-then-escalate sequence, and the only place that
  knows who the recipient is and therefore what language to write in
apps/core-api/src/notification/notification.entity.ts
  recipientPhone / recipientChatId: the precedent for a per-channel recipient column
apps/core-api/src/notification/channels/sms-notification.channel.ts
  the channel contract to follow — canHandle reads a column, send calls one transport
apps/core-api/src/notification/channels/email-notification.channel.ts
  the console.log stub this brief replaces
apps/core-api/src/notification/services/user-resolver.service.ts
  getAvailableChannels, which today can never return EMAIL
apps/core-api/src/libs/i18n/i18n.templates.sms.ts
  SmsTemplate, SmsTemplateParams and SmsContent, reused as the escalation key
apps/core-api/src/libs/i18n/i18n.templates.email.ts
  the catalog introduced by the dependency brief, extended here
apps/core-api/src/mail/mail.service.ts
  sendMail, introduced by the dependency brief
apps/core-api/src/agency/agency.notifier.ts
  notifyUser / notifyOwner / notifyMembers — audience resolution, unchanged here
```

The five escalating call sites are `agency/agency.member.service.ts:257` and `:392`,
`agency/agency.service.ts:251` and `:269`, and `publishing/publishing.processor.ts:213`.
None of them changes.

**Task-specific invariants.**

- The in-app `SYSTEM` record is the notification and is always written first. No email
  failure, missing address or transport error may remove it or make the action that
  triggered it appear to fail.
- Exactly one off-platform delivery row per escalated event. Writing both an email and an
  SMS row would bill twice and, more importantly, would double-count in any support view.
- The escalation language is resolved from `UserEntity.locale` at the dispatcher, never at
  the call site. Call sites name what to say and supply values; they never pick a language
  and never pick a channel.
- `/notifications` and `/notifications/unread-count` filter on `SYSTEM`. An EMAIL row must
  be as invisible to those surfaces as an SMS row is — verify, do not assume.
- Do not revive `NotificationPreferenceEntity`. Its toggles are inert by decision.

## 1. Outcome

When an agency user who has an email address is notified of an event in the escalation tier,
the off-platform copy arrives as an email in their recorded language instead of as an SMS,
and no SMS is billed. A user with only a phone number keeps receiving SMS exactly as today.
Every recipient still gets the in-app record either way.

## 2. Evidence and reason

Observed: `docs/engine/notifications.md`, "Channels", states that "SMS is the only real
off-platform channel" and that "Email and push are `console.log` stubs, and `UserEntity` has
no email field at all". The first half of that is what this brief changes; the second half
was already changed by the dependency brief. The document must be corrected as part of this
work or it becomes actively misleading about the delivery model.

Observed: `EmailNotificationChannel.canHandle` reads `notification.metadata?.recipientEmail`
while `SmsNotificationChannel.canHandle` reads the `recipientPhone` column. The metadata
route is untyped, unindexed and inconsistent with every other channel; a real email channel
needs a real column.

Observed: `UserResolverService.getAvailableChannels` pushes SMS for `user.phone` and
`TELEGRAM_BOT` for `user.chatId` and has no email branch, so email can never be auto-detected
however many users hold an address.

Observed: `handleEventRequest` renders the SMS body with
`renderSmsContent(request.sms, user.locale)` at the moment it writes the row, "the first
point that knows who the recipient is". That is the correct place to choose the channel too,
and it is the only place with both the recipient and the event in hand.

Observed: `SmsTemplate` and `NotificationEvent` share identical string values for all five
escalating events, so an email catalog can be keyed by the existing `SmsContent` union
without any new mapping table and without touching a call site.

## 3. Decided behavior

**Column.** Add `recipientEmail?: string` to `NotificationEntity`, nullable, beside
`recipientPhone`. `MigrationService` generates the migration on the next dev boot.

**Catalog.** Extend `i18n.templates.email.ts` with one entry per escalating template,
reusing the existing `SmsTemplate` members and `SmsTemplateParams` types as the key and
parameter contract, and export `renderEscalationEmail(content: SmsContent, locale)` returning
`{ subject, text, html }`. Every entry supplies a subject, a plain-text body and an HTML
body, in `fa` and `en`; Persian bodies set `dir="rtl"` and `lang="fa"`.

An email is not a 70-character SMS. Each body may carry the sentence, one line of context,
and a labelled link to the destination the event already declares in `link` — but no
marketing, no logo, and no unsubscribe footer, because every message in this tier is
transactional and consequential.

**Channel selection.** In `handleEventRequest`, after the `SYSTEM` record is written and
emitted, choose exactly one escalation channel:

1. `user.email` present → write one `EMAIL` row with `recipientEmail` set and the body
   rendered by `renderEscalationEmail`;
2. else `user.phone` present → write one `SMS` row, exactly as today;
3. else log the existing "no channel to escalate to" warning and return the record alone.

Email wins whenever both exist. Keep the current structure around it: the escalation stays
inside its own try/catch, still reads the row back and logs a warning when delivery marked it
`FAILED`, and still returns `[record]` on any failure.

When `request.sms` is absent, fall back to the English `message` for the body and derive the
subject from it, matching the existing SMS fallback.

**Channel implementation.** Rewrite `EmailNotificationChannel`: `canHandle` returns true for
`type === EMAIL && !!notification.recipientEmail`; `send` calls `MailService.sendMail` and
throws when it reports failure, so `BaseNotificationChannel.sendWithErrorHandling` records
the error. Read the subject and HTML from `notification.metadata` — the dispatcher stores
both there when it writes the row, since the entity has one `message` column and the plain
text belongs in it.

**Resolver.** `getAvailableChannels` pushes `EMAIL` when `user.email` is set, ordered before
SMS.

**Dev mode.** `deliverNotification` currently returns early for every channel in
development. Leave that behavior alone; it is how the whole notification system is verified
locally. Verify this brief's delivery with `NODE_ENV` unset to development's default only for
the one manual send described in section 6.

## 4. Scope

**In:**

- `apps/core-api/src/notification/notification.entity.ts` — `recipientEmail` and its
  migration.
- `apps/core-api/src/notification/services/notification-dispatcher.service.ts` — channel
  selection in `handleEventRequest`.
- `apps/core-api/src/notification/channels/email-notification.channel.ts` — real delivery.
- `apps/core-api/src/notification/services/user-resolver.service.ts` — the EMAIL branch.
- `apps/core-api/src/notification/notification.module.ts` — import `MailModule`.
- `apps/core-api/src/libs/i18n/i18n.templates.email.ts` — the five escalation templates.
- `docs/engine/notifications.md` — the "Channels" section and the build-status note.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Renaming `SmsTemplate` / `SmsContent` to channel-neutral names | Mechanical but touches five call sites and `agency.notifier.ts`, widening the diff and colliding with the invitations brief. The names now cover both channels; record the debt in the engine doc |
| Any change to the five escalating call sites | The whole point of resolving channel at the dispatcher is that they do not change |
| Widening the escalation tier now that email is cheap | A real product decision about notification volume, and `docs/engine/notifications.md` argues the current tier deliberately. Route it to the founder, not into this brief |
| Sending both email and SMS | Founder decision 2026-08-27: email replaces SMS |
| User-facing channel preferences | `docs/engine/notifications.md` records why the preference screen was removed |
| Push and Telegram channels | Still stubs with no connect flow |
| Bounce handling, suppression lists, delivery receipts | No surface consumes them; `status` on the row is the current granularity |
| Showing delivery channel in the PWA surfaces | Explicitly rejected by the engine doc — agency users see the event, not its delivery |

## 5. Decisions and blockers

None — this brief is decision-complete once its dependency lands.

## 6. Verification bar

Set up two development users: one with both phone and email, one with phone only.

- Trigger an escalating event for the email-bearing user — inviting them to an agency
  through `agency.member.service` is the cheapest path. Then assert on the rows: exactly one
  `SYSTEM` row and exactly one `EMAIL` row with `recipientEmail` populated, and **zero** new
  `SMS` rows for that user.
- The email arrives in that mailbox with a subject, a readable plain-text part, and a working
  link to the destination in the record's `link`.
- Repeat with `locale = 'en'` on the recipient and confirm subject and body change language.
- Trigger the same event for the phone-only user: one `SYSTEM` row and one `SMS` row, no
  `EMAIL` row. This is the regression that proves nothing shipped was taken away.
- `GET /api/v1/notifications` and `GET /api/v1/notifications/unread-count` for the
  email-bearing user report the event exactly once, and the EMAIL row appears in neither.
- Force a failure — set `SMTP_PASS` to a wrong value for one send — and confirm the `SYSTEM`
  record still exists and is readable in the panel while the `EMAIL` row is marked `FAILED`
  with an error message. Do this at most once: repeated auth failures auto-ban the source IP
  at the mail server.
- `pnpm --filter core-api lint` passes.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | `docs/engine/notifications.md` — rewrite "Channels" so it states that email is the escalation channel when the recipient has an address and SMS is the fallback, and correct the "Email and push are console.log stubs" and "UserEntity has no email field" sentences. Update "Build status" with the new contract, not with a narration of this task |
| Milestone status, blocker, or next step | `docs/e2-state.md` only if a stated next step referenced SMS-only escalation |
| Product scope, priority, or gate | none |
