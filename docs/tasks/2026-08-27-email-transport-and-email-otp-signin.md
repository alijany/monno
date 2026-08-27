# Task — Let a person sign in with an email address and a one-time code

**Written:** 2026-08-27 · **Product backlog:** none
**Depends on:** nothing
**Source:** Founder decision, 2026-08-27 email/Google authentication study (mail server built and documented in the uncommitted `temp/veravoy-mail-server-reference.md`)

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns whether it
is queued or in the backlog. A `ready`/`decision-complete` brief has no unresolved choice;
unresolved choices make it `blocked`.

## 0. Working set

**Read:** `apps/core-api/AGENTS.md`; the auth, user, sms, and i18n files named below; and
`docs/engine/localization.md` section "Out-of-band messages" for why backend-rendered copy
lives in a catalog rather than at the call site. **Do not read:** the notification module
(a later brief owns email notifications), the PWA login UI (a later brief owns it), the
Instagram module, crawler code, or `docs/archive/`.

**Files and precedents.**

```text
apps/core-api/src/sms/sms.module.ts
  the shape a thin transport module takes here: module, one service, exported
apps/core-api/src/sms/sms.service.ts
  transport service reading credentials from ConfigService and never throwing on send
apps/core-api/src/auth/auth.service.ts
  sendOtp / verifyOtp, the OTP cache-key convention, otpLocaleCacheKey /
  consumeOtpLocale, and the find-or-create-plus-claim-invitations tail to be extracted
apps/core-api/src/auth/auth.controller.ts
  throttle decorators and `formPipes` on the two existing OTP endpoints
apps/core-api/src/auth/dtos/otp.dto.ts
  DTO precedent; its VerifyOtpDto pins @Length(4,4) and must not be widened
apps/core-api/src/libs/i18n/i18n.templates.sms.ts
  the catalog pattern to mirror: enum, per-template param map, distributed union,
  render function that falls back to Persian rather than throwing
apps/core-api/src/libs/i18n/i18n.constants.ts
  AppLocale, isSupportedLocale, resolveLocale
apps/core-api/src/user/user.entity.ts
  where email and emailVerifiedAt are added
apps/core-api/src/agency/agency.member.service.ts
  acceptPendingInvitations(userId), which every sign-in path must call
apps/core-api/.env.example
  environment contract
```

**Task-specific invariants.**

- `nodemailer` is a new production dependency, approved as part of this decision. Add no
  other mail library; in particular do not add a DKIM signer — the server signs every
  authenticated submission itself.
- The `From` address must equal the authenticated SMTP account or one of its aliases. The
  server answers anything else with `501 5.5.4` and the message is lost. Read `SMTP_FROM`
  and `SMTP_USER` from config; never accept a caller-supplied sender.
- Never retry a rejected SMTP authentication in a loop. The server auto-bans a source IP
  after repeated auth failures, which would lock out the API host itself.
- Keep TLS verification on (`rejectUnauthorized: true`, `minVersion: 'TLSv1.2'`). The
  server presents a valid Let's Encrypt chain; disabling verification hides real failures.
- Phone remains a nullable unique column and stays the identity for every existing user.
  Email is a second, independent identity — this brief introduces no link between them.
- Email OTP is six digits. The existing phone OTP stays four; do not unify them and do not
  relax `VerifyOtpDto`.

## 1. Outcome

A person who has never given the platform a phone number can enter an email address on the
API, receive a one-time code by email in the language their browser negotiated, submit it,
and get the same access token, refresh token and user payload that phone sign-in returns.
Signing in this way claims any pending agency invitation exactly as phone sign-in does.
Existing phone sign-in is byte-for-byte unchanged.

## 2. Evidence and reason

Observed: `apps/core-api/src/user/user.entity.ts` has `phone`, `chatId`, `locale` and no
email column of any kind. `apps/core-api/src/auth/auth.service.ts` resolves every account
through `{ phone: validatedPhone.number }`, and `verifyOtp` is the only code path that
calls `this.members.acceptPendingInvitations(user.id)` — so any second sign-in method added
beside it silently drops agency invitations unless that tail is shared.

Observed: `generateTokens` sets the JWT claim `username: user.phone`. Nothing reads it —
`apps/core-api/src/auth/strategies/jwt.strategy.ts` validates on `payload.sub` only — but an
email-only account would mint tokens carrying `username: undefined`.

Observed: `auth.service.ts` already generalises OTP storage. `verifyOtpFromCache(cacheKey,
otp)` takes an arbitrary key, and `otpLocaleCacheKey` parks the negotiated locale beside the
code because the recipient may have no user row yet to have stored one. Email needs the same
two facts and can reuse both mechanisms rather than inventing a parallel one.

Observed: `mail.veravoy.com:587` accepts STARTTLS from the devcontainer with
`Verify return code: 0 (ok)`, so this is verifiable locally without a tunnel.

## 3. Decided behavior

**Transport.** Add `apps/core-api/src/mail/` containing `mail.module.ts` and
`mail.service.ts`, shaped like `src/sms/`. The service builds one pooled nodemailer
transport at construction from `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`
(`secure: false`, `requireTLS: true`, `pool: true`), exposes
`sendMail({ to, subject, text, html })`, and returns `{ success: boolean }` rather than
throwing — the same contract `SmsService.sendSms` offers its callers. Call
`transporter.verify()` once at module init and log the result; a failed verify logs an
error and leaves the service returning `success: false`, it does not abort boot.

When `SMTP_USER` is not configured, `sendMail` logs and returns `success: false` without
opening a connection, so a developer with no credentials still gets a working API.

**Identity.** Add to `UserEntity`:

- `email?: string` — nullable, `@Unique()`, stored lowercased and trimmed;
- `emailVerifiedAt?: Date` — set the first time a code for that address verifies.

Normalise with lowercase and trim only. Do not strip plus-addressing or dots: two different
people can own `a+x@` and `a@`, and collapsing them would merge accounts.

**Catalog.** Add `apps/core-api/src/libs/i18n/i18n.templates.email.ts`, mirroring the
structure of `i18n.templates.sms.ts` — an `EmailTemplate` enum, a per-template param map, a
distributed `EmailContent` union, and `renderEmail` / `renderEmailContent` that resolve an
unknown locale to Persian instead of throwing. The difference from the SMS catalog is the
return type: each entry renders `{ subject, text, html }`, and every template must supply
both a plain-text and an HTML body. Persian bodies set `dir="rtl"` and `lang="fa"` on the
HTML root element. This brief adds exactly one member, `EmailTemplate.OTP`.

**Endpoints.** On the existing `AuthController`:

- `POST /auth/email/otp/send` — body `{ email, locale? }`, throttled `5 / 60_000`;
- `POST /auth/email/otp/verify` — body `{ email, otp, deviceId? }`, throttled `10 / 60_000`.

Both use `@Body(...formPipes)` and new DTOs in `auth/dtos/email-otp.dto.ts`; the verify DTO
pins `@Length(6, 6)`. Mirror the throttling and pipe usage of the phone endpoints exactly.

**Service.** In `AuthService`:

- `sendEmailOtp(email, locale?)` generates a six-digit code, stores it at
  `otp:email:<normalised>` under the existing `OTP_EXPIRATION`, parks the locale at
  `otp-locale:email:<normalised>` using the same park/consume pair as the phone flow, and
  sends `EmailTemplate.OTP` through `MailService`.
- In development, log the code the way `sendOtp` does. Unlike the phone path, **still
  attempt delivery whenever SMTP is configured**, in every environment — the log line is an
  addition in development, not a substitute for sending. This is what makes the transport
  verifiable without changing `NODE_ENV`.
- `verifyEmailOtp(email, otp, deviceId?)` validates through `verifyOtpFromCache`, then hands
  off to the shared tail below.

**Shared sign-in tail.** Extract the second half of `verifyOtp` — find-or-create the user,
assign `Role.USER` with `InvitationStatus.ACCEPTED` on creation, record the consumed locale
when it differs, call `members.acceptPendingInvitations(user.id)` inside its existing
non-fatal try/catch, and return `generateTokens` plus `isNewUser` — into one private method
that both the phone and email paths call. `verifyOtp`'s observable behavior must not change.
This extraction is the point of the brief: it is what lets Google sign-in and email
invitations be correct later instead of each re-deriving who claims an invitation.

Set `emailVerifiedAt` on the email path when the address is first confirmed.

**JWT claim.** Change `generateTokens` to `username: user.phone ?? user.email ?? String(user.id)`
so the claim is always populated. Nothing reads it; this prevents a token carrying
`undefined`.

**Environment.** Add to `apps/core-api/.env.example`, in a new `Mail (SMTP)` section:
`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`. Ship placeholder values
only; the real password belongs in `apps/core-api/.env`, never in an example file, a brief,
or a commit.

## 4. Scope

**In:**

- `apps/core-api/src/mail/` — new module and transport service; `nodemailer` added to
  `apps/core-api/package.json`.
- `apps/core-api/src/libs/i18n/i18n.templates.email.ts` — new catalog, `OTP` member only.
- `apps/core-api/src/user/user.entity.ts` — `email`, `emailVerifiedAt`, and the migration
  `MigrationService` generates for them on the next dev boot.
- `apps/core-api/src/auth/` — two endpoints, `auth/dtos/email-otp.dto.ts`, the two new
  service methods, the extracted shared sign-in tail, and the `username` claim fix.
- `apps/core-api/.env.example` — the SMTP block.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Any PWA login UI | Owned by `2026-08-27-email-signin-login-panel.md`; this brief is verifiable over the API |
| Email notification delivery, `recipientEmail`, escalation policy | Owned by `2026-08-27-email-escalation-replaces-sms.md`, which extends this brief's catalog |
| Google sign-in | Owned by `2026-08-27-google-signin.md`, which consumes this brief's shared tail |
| Inviting a colleague by email | Owned by `2026-08-27-agency-invitations-by-email.md` |
| Linking an email to an existing phone account, and any merge of two rows for one human | Founder decision 2026-08-27: no account linking in v1. A verified email that matches no row creates a new account |
| Reviving `NotificationPreferenceEntity`'s inert `emailEnabled` toggle | `docs/engine/notifications.md` records why preferences were removed; nothing here changes that |
| Inbound mail, IMAP, reply parsing, bounce handling | No product surface consumes them |
| Unifying phone and email OTP lengths | Would change the shipped phone flow for no user-visible gain |

## 5. Decisions and blockers

**Resolved 2026-08-27 — this brief is decision-complete.**

The dedicated sending account exists and its credentials are in `apps/core-api/.env`:

- Stalwart Account id `d`, `noreply@veravoy.com`, on domain `b` (`veravoy.com`).
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` and `SMTP_FROM` are set. Read them
  through `ConfigService`; they are not in `.env.example`, which this brief still must
  populate with placeholders.
- SMTP AUTH was verified against `127.0.0.1:587` on the server and returned
  `235 2.7.0 Authentication succeeded`.
- The server admin account was not used and must not be. Revoke this one in isolation with
  `sw delete Account --ids d` if it ever leaks.

**Deliverability is proven for the server path.** A message sent through this account on
2026-08-27 was received at Gmail with `dkim=pass` (`s=v1-rsa-20260827`), `spf=pass` and
`dmarc=pass` under `p=REJECT`, carrying exactly one DKIM signature and a `Return-Path`
aligned with `From`. DNS, DKIM signing, SPF, DMARC and reverse DNS therefore need no
investigation.

That message was sent from a desktop mail client, not from the API. The nodemailer transport
this brief adds still has to clear the same bar in section 6. The value of the distinction is
diagnostic: if that send fails, the fault is in the application — authentication, a `From`
that does not match `SMTP_USER`, or STARTTLS negotiation — and not in the mail server or the
zone.

**Prerequisite, resolved:** `temp/` is now in `.gitignore`. It holds two private SSH keys
and the mail server's admin password; keep it out of any commit.

## 6. Verification bar

- `POST /api/v1/auth/email/otp/send` with a real external address returns 2xx and the
  message arrives in that mailbox, subject and body in the requested locale. Send once in
  `fa` and once in `en` and confirm the bodies differ.
- The received message's `Authentication-Results` header shows `dkim=pass`, `spf=pass` and
  `dmarc=pass`. Gmail's *Show original* is sufficient evidence. A `dkim=neutral` result
  means the wrong signer is active and is a failure.
- `POST /api/v1/auth/email/otp/verify` with that code returns `access_token`,
  `refresh_token`, `isNewUser: true` and a user payload; the created row carries the
  lowercased email and a non-null `emailVerifiedAt`.
- The returned access token is accepted by `GET /api/v1/auth/profile`.
- Submitting the same code a second time is refused — the code is single-use.
- Regression: the existing phone flow still works end to end. `POST /auth/otp/send` for a
  known development number, read the code from `/tmp/back.log`, verify, and confirm the
  response shape is unchanged and the user's roles are intact.
- Regression: a user with a pending agency invitation who signs in **by phone** still lands
  inside the agency, proving the extracted tail preserved `acceptPendingInvitations`.
- `pnpm --filter core-api lint` passes, and `pnpm --filter core-api build` passes because
  this brief adds a dependency and a module.

Do not send test mail to third-party addresses beyond one mailbox you control.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | `docs/engine/localization.md`, "Out-of-band messages" — the backend now renders a second out-of-band catalog, and email carries a subject that SMS has no equivalent for |
| Milestone status, blocker, or next step | `docs/e2-state.md` only if email sign-in changes a stated next step; otherwise none |
| Product scope, priority, or gate | `docs/product/mvp.md` E4-1 — its scope line reads "Agency signup/login"; extend it only if the founder treats email sign-in as a scope change rather than a channel addition |

`apps/core-api/src/auth/README.md` is already stale — it documents a `local.strategy.ts`
that does not exist and lists "social media login integration" as a future enhancement.
Correct the OTP and endpoint sections it now contradicts; do not rewrite the file wholesale.
