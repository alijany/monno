# Notifications

**Status:** built. This document owns the
notification model — what is notified, who receives it, through which channels, and what
the in-app surfaces are for. It replaces the open decision that was
`e4-agency-shell.md` §6 "Notification model and delivery channels" and its §8 discovery
item; that document now links here.

Scope is the MVP: agency owners and members. Admin and operator notifications keep working
as they do (`sendToAdmins`, `sendToLog`) and are not redesigned here.

The notification engine below is built. The 2026-10-30 launch adds approved event contracts
that are not yet implemented; its task briefs own their delivery/verification work.

## Notifications and deliveries are separate records

There are two different records in this system:

- **a notification** — a durable statement to a person that something happened, which
  they read in the panel and act on;
- **a delivery** — one attempt to reach that person off-platform, by email or SMS.

**The in-app notification is the record. The off-platform copy is an optional escalation on
top of it.** Every notified event writes exactly one `SYSTEM` row for each recipient.
Events in the escalation tier additionally create exactly one delivery row — never one per
channel. The two are recorded separately and a failed delivery never removes the in-app
record.

This separation replaced the earlier delivery-ledger behavior, where an SMS attempt was
also the only in-app row and an unreachable user could therefore lose both channels.

## What is notified

An event earns a notification when a person must know something they cannot see from
where they already are, and can do something about it — or must stop expecting something.
Everything else belongs on the screen that owns it, not in a bell.

| Event | Recipients | Escalated | Why it qualifies |
|---|---|---|---|
| Invited to an agency | the invited user | yes | They cannot discover the invitation from inside the product |
| Agency ownership transferred | the new owner | yes | Their permissions changed without their action |
| Agency activated | every accepted member | yes | The panel becomes usable; otherwise they must keep checking |
| Agency suspended | every accepted member | yes | Writes 403 and crawling and publishing stop (§2.10, `e4-agency-shell.md`). The reason is already recorded in `statusReason`; not sending it makes the whole panel look broken |
| Scheduled post failed to publish | the agency owner | yes | The planner's promise is that you can stop watching it |
| Website review decided | the agency owner | no | Approval starts crawling; rejection carries a note they must act on |
| First tour import completed | the agency owner | no | The moment their catalogue exists, on a schedule they do not control |
| Lead explicitly assigned to someone else (`lead_assigned`) | the newly assigned accepted member | no | Their work changed without their action. One alert per real transfer, sent after commit; self-assignment, response claims, clears, no-ops, retries and refused assignments send none. Lead erasure strips its title/actor metadata |
| Traveler information request received (`traveler_request_received`) | every accepted agency member | no | A traveler is waiting on an agency-wide inbox. One alert per recipient on first intake only, after commit; a replayed submit sends none. Metadata is `{travelerRequestId, tourTitle}`, never contact or message; erasure reduces it to `{travelerRequestId, erased}` |

| Booking request received (`tour_order_requested`) | every accepted agency member | no | A traveler waits for the agency's price on the quote path. Once on first creation, after commit; replays and immediate-checkout orders send none. Metadata is `{reference, tourTitle, travelerCount}`, never the phone or note |
| Booking confirmed (`tour_order_confirmed`) | the traveler | yes | They must pay before a deadline they cannot see anywhere else. The escalation carries reference, toman amount, the deadline in Tehran time and the absolute order link |
| Booking declined (`tour_order_declined`) | the traveler | yes | They must stop expecting the booking. The escalation carries reference and order link; the reason is on the order page |
| Booking paid (`tour_order_paid`) | the traveler, and every accepted agency member | traveler only | The traveler needs proof of payment; on the immediate path the agency must now confirm before its deadline. The settlement handler cannot notify, so the per-minute tour-order tick claims `paidNotifiedAt` under the order lock, then sends: once per settlement. Metadata `{reference, tourTitle, amountMinor, awaitingAgency}` |
| Paid booking confirmed (`tour_order_final_confirmed`) | the traveler | yes | The booking became final after payment |
| Refund pending (`tour_order_refund_pending`) | the traveler | yes | The agency declined or missed its deadline after payment; support will call for the destination account. Once, after the commit that queued the refund |
| Manual refund needed (`tour_order_refund_requested`) | accepted platform admins | no | A refund waits in `/dashboard/refunds` until someone transfers it; sent with `refund_pending` |
| Refund transferred (`tour_order_refunded`) | the traveler | yes | Carries amount and the bank's transfer reference; a repeat record with the same reference sends nothing |
| Agency payout recorded (`tour_order_paid_out`) | accepted members of the booking's agency | no | Sent after the payout commits, with the amount and booking reference. Links to the agency booking detail. An identical retry sends no additional notification |

The traveler escalations are the tier's first non-agency events. They follow the same
channel rule: email when the account has an address, SMS otherwise.

Approved launch additions:

| Event | Recipients | Escalated | Implementation owner |
|---|---|---|---|
| Configured source enters an overdue episode | accepted platform admins | no | `crawl_source_overdue`: one in-app alert per admin per episode (claimed before sending), linking to the agency crawl page; no repeat while overdue, no recovery alert (`e1-extraction-engine.md` §Source coverage and tour freshness) |

Request receipt is not a response or ownership claim. Domain intake must survive a
notification failure, and retry cannot duplicate either. Request/lead erasure clears
readable notification metadata; the request or lead IDs alone cannot leak contact text.

The escalation tier is "events that change whether you can work, plus publish failure".
It stays deliberately small now that email has made the per-message cost negligible: an
out-of-band message arrives without context and cannot be un-sent, and the budget it spends
is attention. Widening the tier is a product decision, not an implementation one.

**Recipient rule: notify whoever must act; when the whole agency is affected, notify
every accepted member.** Membership and ownership events are personal. Status changes are
agency-wide. Delegated-work events (publishing, website review, imports) go to the owner,
who is the one who granted the consent or owns the connection — and a scheduled post does
not record who scheduled it, so there is nobody more specific to tell.

### Deliberately not notified

| Event | Why not |
|---|---|
| Scheduled post published successfully | The calendar already shows it. Success notifications are the fastest way to teach people to ignore the bell |
| Crawl run health, recipe failures | Operator-owned. The agency's path for bad data is the discrepancy report (`e4-agency-shell.md` §6), not an alert |
| Instagram token expiry / revocation | The refresh job does not exist yet. Add the notification with the job, not before |
| Manual lead created | Staff just performed the action; acceptance is not a separate customer delivery. New public request receipt is the explicit event above |
| Lead next action due or overdue | Due work is visible in the lead list's due views; background or off-platform reminders are outside the learning phase |
| Member removed from an agency, role changed | Real but not MVP-essential; revisit if support requests show people are confused by losing access |
| Anything an admin does that an agency cannot act on | Notification volume is a budget, and it is spent on things that change behaviour |

## The model

Three things must be true of every notification the platform sends.

**It is typed.** Free-form message strings at the call site are why the current rows carry
no structure: nothing downstream can tell a membership invitation from an ownership
transfer, which is why every row renders with the same icon. Each event above is a named
type. Presentation — icon, label, urgency, **and the body sentence** — is derived from the
type in the frontend, not guessed from a sentence.

The body is the reason that rule has to reach as far as it does. A sentence rendered at the
call site is rendered once, in one language, and frozen into `message` forever; a reader
in the other language would see that language for the life of the row. So each call site puts the values its
sentence interpolates — `agencyName`, `reason`, `note`, `count` — into `metadata` beside the
ids, and the frontend renders `dashboard.notifications.body.<event>` from them in the
reader's language.

`message` stays required and is written in English, with two jobs left: it is the SMS
body, and it is the fallback the surfaces render when a row cannot be rendered from its
event — an event this build does not know, or a row written before its call site carried
display values. That fallback is why no backfill is needed. An event whose sentence
interpolates nothing needs no metadata and renders from the event even for the oldest rows.

**It links to where the action is.** Every typed event declares its destination, stores it
in the entity's `link`, and both in-app surfaces render it.

**Its audience is resolved from the domain, not the call site.** Agency-wide events fan
out to accepted members; the resolution belongs next to membership, so a new event cannot
invent its own idea of who a member is.

`category` stays on the entity but stops being a product axis. Every row ever written is
`general`, and neither category name describes anything an agency user can distinguish, so
it must not be used as a filter, a preference dimension, or a badge.

## Channels

**Email is the off-platform channel whenever the recipient has an address; SMS is the
fallback when they do not.** Email replaced SMS rather than joining it (founder decision
2026-08-27: it costs a fraction of an SMS for the same message), and *replaced* is the
operative word — an escalated event writes exactly one delivery row. Sending both would
bill twice and, more importantly, would report one invitation as two in any support view.

The choice is made in `NotificationDispatcherService.handleEventRequest`, immediately after
the `SYSTEM` record is written: address first, phone second, and a logged warning when the
recipient has neither. That is the first point that knows who the recipient is, and
therefore the only point that can know which channel to use and what language to write in.
Call sites name what to say and supply its values; they pick neither.
`UserResolverService.getAvailableChannels` orders `EMAIL` ahead of `SMS` for the same
reason. The escalation stays inside its own try/catch: a missing address, an unreachable
provider or a rejected message can never remove the record the reader acts on, and never
makes the action that triggered it appear to fail.

**SMS is a per-deployment capability.** `SMS_ENABLED=false` stands a deployment up with no
SMS provider at all, and `getAvailableChannels` then stops offering the channel even to a
recipient who has a number — such a recipient falls to the in-app record alone, through the
existing "no available channels" warning. It is a deploy-time decision rather than a
setting: sign-in, phone changes and invitations by number are refused by the API on the same
flag (`SmsService.isEnabled`), so a deployment that turns it off never acquires a
phone-identified account in the first place. Turning it off on a deployment that already has
one would lock that account out, because there is no account linking.

Telegram delivery is implemented but needs `chatId`, which is null for every user and has
no connect flow. Push is still a `console.log` stub. The MVP ships email, SMS and in-app,
and does not offer the other two anywhere in the interface.

`TelegramNotificationChannel` sends direct through the injected `HttpService`. The outbound
proxy it used to route through was removed; see `e2-engagement-agent.md` §10.

**The escalation is written in the recipient's language.** It is the only copy this backend
renders itself, because it is the only one with no request behind it to read a language
from. Call sites hand the notifier a template reference and its values —
`sms: { template, params }` — and the dispatcher renders it against `UserEntity.locale` as
it writes the delivery row. A call site that escalates without one falls back to the
English `message`, which is what every row written before this contract carries. The
catalogs and the reason the locale is stored rather than negotiated are in
`localization.md` §"Out-of-band messages".

**One template reference renders either channel.** `renderEscalationEmail` in
`i18n.templates.email.ts` is keyed by the same `SmsTemplate` members and
`SmsTemplateParams` types the SMS catalog uses, so the channel changed without a single
call site changing with it. An email adds a subject and an HTML body: the plain text lives
in the entity's one `message` column, the subject and HTML ride in `metadata`, and the
address is a `recipientEmail` column beside `recipientPhone` — a column and not a metadata
key, because the channel reads it to decide it can handle the row. Bodies carry the
sentence, one line of context and a labelled link to the event's own destination as an
absolute URL. HTML messages use the shared transactional shell in `i18n.email.layout.ts`:
a text wordmark, hidden preheader, responsive table-based card, accessible heading and
button, visible fallback URL, explicit RTL/LTR direction and a localized automated-message
footer. There is still no marketing or unsubscribe link, because every message in this tier
is transactional and an unsubscribe link on "your access has been suspended" is an offer
the product cannot honour. The SMTP transport marks messages `Auto-Submitted` to avoid
vacation-responder and automated-reply loops.

**Deliverability also has an operational half.** Before production sends from the real
domain, its owner must configure SPF, DKIM and DMARC with the SMTP/domain providers and
verify forward/reverse DNS for the sending host. `SMTP_FROM` must use an aligned domain.
These are DNS and provider settings, not application variables the API can safely invent.
The transport already requires TLS 1.2 or newer; Nodemailer supplies the RFC 5322 headers,
date, message ID and multipart MIME structure from the declared `subject`, `text` and
`html`. Because these messages are transactional rather than subscribed marketing, the
product must not advertise a one-click unsubscribe it cannot honour.

*Naming debt:* `SmsTemplate`, `SmsContent` and `EventNotificationRequest.sms` now name copy
that is usually delivered by email. Renaming them is mechanical but touches every escalating
call site, so it was deliberately left out of the change that made email the default.

**There are no user-facing notification preferences at MVP.** The preferences screen
offered ten toggles across two meaningless categories and four channels, and none of them
were consulted by the dispatcher — `isNotificationEnabled` is never called — so every
control on it was inert. With seven events, all of them consequential, a preference centre
is a promise the product cannot keep. The entity, endpoints and service stay; the screen
and its navigation entry go. Re-introduce preferences when there is an event worth muting.

## The in-app surfaces

Two surfaces, one job each, and they must agree.

**The bell dropdown** answers *is there anything I need to deal with right now?* It shows
unread items only, newest first, each one a link to the place the work is done. Its badge
is the authoritative unread count from `/notifications/unread-count`.

**`/dashboard/notifications`** answers *what has happened to my agency, and what did I
miss?* It is the same records in a scannable, paginated list.

Both present the **event**, not its delivery: what happened, when (relative time — an
absolute Jalali timestamp makes the reader do arithmetic to answer "is this new?"), and
where to go. Delivery channel and delivery status are not shown to agency users. They stay
in the database for support and admin diagnosis; an agency has no use for the news that
their own SMS was marked `sent`.

Both read `SYSTEM` rows only. An escalated event writes a delivery row beside its record,
and counting or listing both would report one invitation as two — so `/notifications` and
`/notifications/unread-count` filter on the type, and the list DTO's `type` filter is not
applied. Channel is not a product axis for an agency user.

The two surfaces share one event→icon→label→body mapping
(`notifications.presentation.tsx`), and an event they do not know falls back to the bell
and to the stored `message`, so a row written before typed events still renders. They previously disagreed — the list
rendered emoji while the dropdown had already been corrected to Tabler icons — and a
notification that looks like one thing in the bell and another in the list reads as two
different systems.

## Build status

Landed: the entity, dispatcher, delivery, SMS channel, read/unread/all-read endpoints,
the unread-count endpoint, both in-app surfaces, and — on 2026-08-19 — the
SYSTEM-record-plus-escalation split, typed events with links
(`NotificationService.sendEvent`, the `SYSTEM` channel, `NotificationEvent` and the `event`
column), and agency-side audience resolution in `src/agency/agency.notifier.ts`
(`notifyUser` / `notifyOwner` / `notifyMembers`). The three existing events — invitation,
ownership transfer, publish failure — now write a record plus an SMS escalation. Every
event in the table above is now sent: activation, suspension, the website decision and the
first import landed on 2026-08-19.

Also on 2026-08-19 the two in-app surfaces began presenting the event rather than the
delivery, and the preferences screen was removed. Channel, delivery status and category no
longer appear in either surface; the list filters on read state instead of category, both
read their unread count from `/notifications/unread-count`, and times are relative.

On 2026-08-24 the body line joined them: the seven call sites carry their display values in
`metadata`, `notifications.presentation.tsx` maps each event to its
`dashboard.notifications.body.*` sentence, and both surfaces render that instead of the
stored `message`, which remains the SMS body and the fallback for unknown events and
pre-existing rows.

The SMS half followed on the same day: the five escalating call sites pass a template
reference instead of relying on the `message`, and the dispatcher renders it in the
recipient's recorded language.

On 2026-08-27 email became that escalation wherever the recipient has an address, with SMS
kept as the fallback: `NotificationEntity.recipientEmail`, a real `EmailNotificationChannel`
over `MailService`, the escalation catalog in `i18n.templates.email.ts`, and the
address-then-phone choice in the dispatcher. Exactly one delivery row per escalated event
is the contract; the five call sites did not change.

On 2026-11-09 the platform-admin crawl alert landed: `crawl_source_overdue`, sent through
`AgencyNotifier.notifyUser` to each accepted platform admin, with a per-episode claim row
so evaluators on several processes alert once.

Nothing from this document is outstanding beyond the naming debt recorded under
"Channels". The `events.*` labels exist in the shared map
and both catalogs but neither surface renders one yet — the body is the primary line — so
they are available for a surface that needs a short event name.
