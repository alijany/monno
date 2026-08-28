# Task — Protect transactional email reputation under failures and bursts

**Written:** 2026-08-28 · **Product backlog:** none
**Depends on:** nothing
**Source:** Founder-approved deliverability follow-up after live SMTP and inbox validation on 2026-08-28

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns whether it
is queued or in the backlog. A `ready`/`decision-complete` brief has no unresolved choice;
unresolved choices make it `blocked`.

## 0. Working set

**Read:** `apps/core-api/AGENTS.md`; `docs/engine/notifications.md` sections "The escalation
channels" and "One template reference renders either channel"; the mail, authentication,
notification delivery and Bull queue files named below. **Do not read:** PWA presentation,
SMS providers, Instagram business logic, crawler implementation beyond the named queue
limiter precedent, marketing/subscription work, or `docs/archive/`.

**Files and precedents.**

```text
apps/core-api/src/mail/mail.service.ts
  synchronous SMTP acceptance boundary and transport security
apps/core-api/src/mail/mail.module.ts
  owner for mail delivery-event and suppression services
apps/core-api/src/auth/auth.controller.ts
  existing IP-based email OTP throttle
apps/core-api/src/auth/auth.service.ts
  direct, user-requested OTP send and normalized address
apps/core-api/src/notification/notification.entity.ts
  persisted email delivery status, recipient and provider-error state
apps/core-api/src/notification/services/notification-delivery.service.ts
  current synchronous event-to-channel delivery and status transitions
apps/core-api/src/notification/channels/email-notification.channel.ts
  notification email transport hand-off
apps/core-api/src/notification/notification.module.ts
  email channel registration and future delivery queue ownership
apps/core-api/src/publishing/publishing.dispatcher.ts
apps/core-api/src/publishing/publishing.processor.ts
  existing durable Bull producer/processor and retry precedent
apps/core-api/src/crawler/crawler.module.ts
  existing Bull queue limiter configuration precedent
apps/core-api/.env.example
  documented mail-event authentication and notification-rate configuration
apps/core-api/migrations/
  explicit production schema migration precedent
```

**Task-specific invariants.**

- Production already sends from a dedicated IP; SPF, DKIM and DMARC pass; forward/reverse
  DNS, Google Postmaster Tools, sender reputation and live SMTP/inbox delivery have been
  checked. Do not reopen, revalidate or replace that infrastructure in this task.
- Every current message is transactional. Do not add list-unsubscribe headers, a preference
  center, marketing consent, newsletters or promotional content.
- A user-requested OTP remains an immediate authentication dependency. Never put it behind
  the notification warm-up queue or a delivery-event dependency.
- Do not log raw email addresses, provider payloads, OTPs, webhook secrets or message bodies.
  Store only the normalized fields needed for idempotency, suppression and diagnosis.
- New persistence entities extend the bases in `src/libs/orm/`; production schema changes
  ship as explicit migrations.

## 1. Outcome

Permanent bounces and spam complaints stop future inappropriate sends, repeated OTP requests
cannot email-bomb one recipient through multiple source IPs, and queued notification traffic
leaves the dedicated IP at a controlled rate with retry backoff. Explicit OTP requests stay
fast, while notification bursts and transient provider failures cannot damage sender
reputation.

## 2. Evidence and reason

**[OBSERVED]** `MailService.sendMail` marks success when SMTP accepts a message and has no
path for an asynchronous delivery, bounce or complaint event. No bounce, complaint,
suppression or provider-event implementation exists under `src/mail/`, `src/notification/`
or current engine docs. A later hard bounce therefore cannot correct a `SENT` notification
or stop another send to the same address.

**[OBSERVED]** `POST /auth/email/otp/send` is limited to five requests per minute by the
stock Nest throttler tracker. `CodedThrottlerGuard` changes only the error payload and does
not override tracker identity, so the protection is source-IP based. `AuthService` stores
the latest code under `otp:email:<normalized address>` but has no atomic cooldown, hourly
limit or daily limit for the recipient itself. Multiple IPs can repeatedly target one
mailbox.

**[OBSERVED]** notification rows are emitted to `NotificationDeliveryService` and handed to
the email channel synchronously. Although Bull is already configured for other domains,
notification email has no durable queue, send-rate limiter or retry backoff. A burst of
events becomes a burst of SMTP submissions.

**[EVIDENCE-BACKED]** SMTP acceptance and final delivery are separate states. Hard bounces,
repeated invalid recipients, complaint rates and abrupt volume changes affect sender
reputation, so the application must consume the production provider's authenticated event
source rather than infer delivery from one successful SMTP command.

## 3. Decided behavior

1. Introduce a mail delivery-event adapter at the mail-module boundary. It accepts the
   production provider's authenticated event payload and normalizes only `providerEventId`,
   `providerMessageId`, event kind, normalized recipient, provider timestamp and a bounded
   diagnostic code. Reject unauthenticated, malformed, oversized and stale payloads before
   persistence. Processing is idempotent by provider event ID.
2. Capture the provider message ID returned by SMTP and persist it on the EMAIL notification
   row. SMTP acceptance moves a queued notification to `SENT`; a provider delivery event
   moves it to `DELIVERED`; a terminal bounce moves it to `FAILED` with a bounded error code.
   Events that arrive twice or out of order cannot regress `DELIVERED` or duplicate a
   suppression.
3. Add a unique normalized-address suppression record with reason, scope, provider event
   reference and timestamps:
   - a hard/permanent bounce suppresses all email to that address until an operator clears
     it or the address is replaced and reverified;
   - a complaint suppresses automated notification emails, but does not block a later OTP
     explicitly requested by the address owner;
   - a soft/temporary bounce creates no permanent suppression. It follows bounded retry and
     backoff, then leaves the affected notification `FAILED` if attempts are exhausted.
4. Check suppression twice for notification email: before enqueue and immediately before
   SMTP submission. This closes the race where a complaint arrives while jobs are waiting.
   A suppressed notification is marked `CANCELED` with a non-sensitive reason and never
   reaches SMTP.
5. Check hard-bounce suppression before an email OTP send. Return the same outward accepted
   response shape as a normal request without contacting SMTP, so suppression state cannot
   be used to enumerate accounts or addresses. Complaint-only suppression does not block an
   explicit OTP request.
6. Add atomic Redis limits keyed by a one-way digest of the normalized recipient, alongside
   the existing IP limit:
   - at most one email OTP submission per recipient per 60 seconds;
   - at most five per recipient in one rolling hour;
   - at most ten per recipient in 24 hours.
   Reserve the limit before SMTP work so concurrent requests and transport failures cannot
   bypass it. A refusal uses the existing `common.rate_limited` 429 contract and reveals no
   account-existence information.
7. Route EMAIL notification rows, and only those rows, through a durable Bull queue. Use the
   notification ID as the job ID so repeated event delivery cannot enqueue duplicates. Keep
   SMS, SYSTEM and direct authentication OTP behavior unchanged.
8. Smooth notification traffic with a configurable minimum interval between SMTP
   submissions, defaulting to 2 seconds (30 messages/minute), queue concurrency one, and no
   burst allowance. Retry transient SMTP/provider failures at most three times with
   exponential backoff beginning at 60 seconds. Do not retry permanent 5xx recipient errors,
   hard bounces, complaints or suppressions.
9. Document the rate as a deployment-controlled warm-up ceiling. Operators may reduce the
   interval in measured steps only after Postmaster/provider data remains healthy; the app
   must not automatically increase volume from elapsed time alone. A restart preserves
   waiting jobs, retry counts and rate control through Redis/Bull.
10. Expose structured, secret-free operational logs or existing metrics hooks for accepted,
    delivered, transient failure, hard bounce, complaint, suppressed, retry and queue-depth
    outcomes. Never treat open rate as a delivery or reputation signal.

## 4. Scope

**In:**

- One production-provider delivery-event adapter, authentication and normalized event
  contract, implemented against the existing validated SMTP/inbox integration.
- Provider message-ID persistence, final delivery-state reconciliation, bounce/complaint
  suppression and idempotency.
- Recipient-scoped Redis protection for email OTP in addition to the existing IP throttle.
- A rate-limited, durable Bull queue for notification email only, with bounded retry and
  backoff.
- Focused migrations, environment examples, automated coverage and owning documentation.

**Out:**

| Deferred | Why it stays out |
|---|---|
| SPF, DKIM, DMARC, PTR, dedicated-IP or Postmaster setup | Already completed and verified operationally. |
| Marketing email and one-click unsubscribe | Current email is transactional and has no subscription contract. |
| Moving OTP delivery into Bull | Login depends on an immediate send; recipient limits own its abuse control. |
| A general multi-channel queue rewrite | Only email bursts affect this deliverability task. |
| An admin suppression-management UI | Initial clearing may use a guarded operational command/service; UI needs separate product scope. |
| Open/click tracking pixels | They are not reliable delivery signals and add privacy/product scope. |
| Automatic reputation-based ramping | Provider/Postmaster signals are operational and delayed; automatic increases are unsafe. |

## 5. Decisions and blockers

None — this brief is decision-complete. The delivery-event adapter is implementation scope,
not a scheduling dependency: use the authenticated bounce/complaint mechanism belonging to
the existing validated SMTP/inbox integration. Prefer its signed webhook, then its
authenticated event API, and use its dedicated bounce/ARF mailbox only when neither event
interface exists. Do not invent a second provider or replace the working transport.

## 6. Verification bar

- `pnpm --filter core-api lint` and `pnpm --filter core-api build` pass, and lint's auto-fix
  diff contains no unrelated changes.
- Focused tests prove the delivery-event adapter rejects missing/invalid authentication,
  malformed and oversized payloads, accepts a valid fixture, and processes the same event ID
  exactly once without any live provider request.
- An SMTP-accepted notification remains `SENT` until a matching delivery event changes it to
  `DELIVERED`. Duplicate and out-of-order events cannot regress status; a terminal bounce
  changes the matching row to `FAILED` and creates exactly one suppression.
- A hard-bounced address reaches neither notification SMTP nor OTP SMTP. A complaint reaches
  neither queued nor newly-created notification SMTP but still permits one explicitly
  requested OTP within the recipient limits. Soft bounces retry only to the prescribed cap.
- Requests for one normalized email from different mocked IPs allow one send in 60 seconds,
  five in an hour and ten in 24 hours. Parallel requests cannot exceed a boundary, expiry
  restores access at the stated time, and different normalized addresses do not share a
  counter.
- Queue tests prove notification email is submitted no faster than one message per configured
  interval, survives a worker restart, deduplicates by notification ID and applies the stated
  transient retry schedule. An OTP request bypasses that queue and attempts immediate SMTP.
- Logs and persisted diagnostics contain no raw webhook body, secret, OTP, message body or
  unmasked recipient address.
- No verification sends a real email, creates a real provider complaint/bounce, changes DNS,
  or mutates production suppression data; use provider fixtures and mocked transport.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | `docs/engine/notifications.md` — SMTP acceptance versus delivery, event ingestion, suppression semantics, OTP exception and notification email queue/rate contract. |
| Milestone status, blocker, or next step | None. |
| Product scope, priority, or gate | None. |
