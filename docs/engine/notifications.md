# Notifications

**Status:** built. This document owns the
notification model — what is notified, who receives it, through which channels, and what
the in-app surfaces are for. It replaces the open decision that was
`e4-agency-shell.md` §6 "Notification model and delivery channels" and its §8 discovery
item; that document now links here.

Scope is the MVP: agency owners and members. Admin and operator notifications keep working
as they do (`sendToAdmins`, `sendToLog`) and are not redesigned here.

## Notifications and deliveries are separate records

There are two different records in this system:

- **a notification** — a durable statement to a person that something happened, which
  they read in the panel and act on;
- **a delivery** — one attempt to reach that person off-platform, over SMS.

**The in-app notification is the record. SMS is an optional escalation on top of it.**
Every notified event writes exactly one `SYSTEM` row for each recipient.
Events in the escalation tier additionally create their SMS delivery row. The two are
recorded separately and a failed SMS never removes the in-app record.

This separation replaced the earlier delivery-ledger behavior, where an SMS attempt was
also the only in-app row and an unreachable user could therefore lose both channels.

## What is notified

An event earns a notification when a person must know something they cannot see from
where they already are, and can do something about it — or must stop expecting something.
Everything else belongs on the screen that owns it, not in a bell.

| Event | Recipients | SMS too | Why it qualifies |
|---|---|---|---|
| Invited to an agency | the invited user | yes | They cannot discover the invitation from inside the product |
| Agency ownership transferred | the new owner | yes | Their permissions changed without their action |
| Agency activated | every accepted member | yes | The panel becomes usable; otherwise they must keep checking |
| Agency suspended | every accepted member | yes | Writes 403 and crawling and publishing stop (§2.10, `e4-agency-shell.md`). The reason is already recorded in `statusReason`; not sending it makes the whole panel look broken |
| Scheduled post failed to publish | the agency owner | yes | The planner's promise is that you can stop watching it |
| Website review decided | the agency owner | no | Approval starts crawling; rejection carries a note they must act on |
| First tour import completed | the agency owner | no | The moment their catalogue exists, on a schedule they do not control |

The escalation tier is "events that change whether you can work, plus publish failure".
It is deliberately small: SMS costs money, arrives without context, and cannot be
un-sent.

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
| Lead delivered (E3-2, P0) | The lead entity is not built. The model below must be able to carry it unchanged when it is |
| Member removed from an agency, role changed | Real but not MVP-essential; revisit if support requests show people are confused by losing access |
| Anything an admin does that an agency cannot act on | Notification volume is a budget, and it is spent on things that change behaviour |

## The model

Three things must be true of every notification the platform sends.

**It is typed.** Each event above is a named type. Presentation — icon, label, urgency — is
derived from the type in the frontend, not guessed from a sentence. Legacy untyped rows use
the neutral fallback presentation.

**It links to where the action is.** Every typed event declares its destination, stores it
in the entity's `link`, and both in-app surfaces render it.

**Its audience is resolved from the domain, not the call site.** Agency-wide events fan
out to accepted members; the resolution belongs next to membership, so a new event cannot
invent its own idea of who a member is.

`category` stays on the entity but stops being a product axis. Every row ever written is
`general`, and neither category name describes anything an agency user can distinguish, so
it must not be used as a filter, a preference dimension, or a badge.

## Channels

**SMS is the only real off-platform channel.** Telegram delivery is implemented but needs
`chatId`, which is null for every user and has no connect flow. Email and push are
`console.log` stubs, and `UserEntity` has no email field at all. The MVP ships SMS and
in-app, and does not offer the other two anywhere in the interface.

**There are no user-facing notification preferences at MVP.** The former preferences
screen offered ten inert toggles across two meaningless categories and four channels; it
and its navigation entry were removed. The entity, endpoints, and service remain for now.
Re-introduce the screen when there is a channel worth choosing between or an event worth
muting.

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

Both read `SYSTEM` rows only. An escalated event writes an SMS row beside its record, and
counting or listing both would report one invitation as two — so `/notifications` and
`/notifications/unread-count` filter on the type, and the list DTO's `type` filter is not
applied. Channel is not a product axis for an agency user.

The two surfaces share one event→icon→label mapping
(`notifications.presentation.tsx`), and an event they do not know falls back to the bell
so a row written before typed events still renders. They previously disagreed — the list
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

Nothing from this document is outstanding. The `events.*` labels exist in the shared map
and both catalogs but neither surface renders one yet — the message is the primary line —
so they are available for a surface that needs a short event name.
