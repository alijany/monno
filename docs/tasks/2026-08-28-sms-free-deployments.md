# Task — Let a deployment run without SMS

**Written:** 2026-08-28 · **Product backlog:** none — deployment configuration, not MVP scope
**Depends on:** nothing
**Source:** Founder decision, 2026-08-28 session. Two choices were settled there and are
recorded in §5; nothing in this brief is open.

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns whether it
is queued or in the backlog.

## 0. Working set

**Read:** `apps/core-api/AGENTS.md`, `apps/pwa/AGENTS.md`, and `docs/engine/notifications.md`
§"Channels" — only to keep the escalation rule correct while editing the channel resolver.
**Do not read:** `docs/archive/`, the crawler docs, `e1-state.md`/`e2-state.md`. This is a
configuration capability, not a product milestone.

**Files and precedents.**

```text
apps/core-api/src/sms/sms.service.ts                     The provider. `isSmsEnabled()` belongs beside it, in SmsModule, so four call sites cannot each invent their own read
apps/core-api/src/auth/auth.controller.ts:82-100         otp/send + otp/verify — the two endpoints to refuse
apps/core-api/src/auth/auth.controller.ts:150-158        `googleAuthorize` refusing on `isConfigured` with CodedServiceUnavailableException — copy this refusal shape exactly
apps/core-api/src/auth/auth.controller.ts:295-312        PATCH profile/phone — third endpoint to refuse
apps/core-api/src/agency/agency.member.service.ts:293    resolveInviteIdentity — the one place a phone invitation can be refused before a user row exists
apps/core-api/src/notification/services/user-resolver.service.ts:39  getAvailableChannels — where SMS stops being offered
apps/pwa/src/config/brand.config.ts                      Precedent for a deployment-constant module; `features.config.ts` goes beside it
apps/pwa/src/components/clarity/clarity.component.analytics.tsx:17   The only existing NEXT_PUBLIC read — the precedent for this flag's frontend half
apps/pwa/Dockerfile:12-13                                Where NEXT_PUBLIC build ARGs are declared
docker-compose.yml:73-76                                 Where they are passed from the root .env
apps/pwa/src/components/auth/auth.component.modal.tsx:30,404-425     CHANNELS array and the segmented control
apps/pwa/src/app/[locale]/dashboard/profile/page.tsx:193-215         Phone row and its change button
apps/pwa/src/app/[locale]/dashboard/agency/members/members.component.invite.tsx  The same segmented control on the invite side
```

**Task-specific invariants.**

- `NEXT_PUBLIC_*` values are inlined at **build** time. `env_file:` in compose applies at
  **runtime** and is not visible to `pnpm build`. A server-component read of a plain
  `SMS_ENABLED` on a prerendered route therefore bakes `undefined` and fails open — this is
  why the frontend half must be a build ARG, not a runtime env read.
- One variable in the root `.env` drives both halves: compose passes
  `NEXT_PUBLIC_SMS_ENABLED: ${SMS_ENABLED}` as a build arg while the API reads `SMS_ENABLED`
  at runtime. Do not introduce two independently-set variables; they will drift.
- **Absent means enabled.** Every existing deployment sets nothing and must behave exactly as
  it does today. Only the literal string `false` disables.
- The crawler's OTP modal and endpoints
  (`dashboard/crawler/crawler.component.otp-login-modal.tsx`, `CrawlerAuthProvider`) drive a
  **crawled site's** own login, not our SMS provider. They are untouched.
- The working tree carries uncommitted edits to `docs/engine/notifications.md`,
  `mail.service.ts` and `email-notification.channel.ts`. Preserve them.

## 1. Outcome

A deployment can be stood up with no SMS provider. On it, people sign in with email or
Google, colleagues are invited by email address, the profile page offers no phone change,
and anyone who arrived expecting to sign in with a phone number reads why they cannot and
what to do instead. On every other deployment nothing changes.

## 2. Evidence and reason

An agency invitation is a `RolesEntity` row pointing at a user row keyed by exactly one
identity ([`agency.member.service.ts:211-230`](../../apps/core-api/src/agency/agency.member.service.ts)),
and `completeSignIn` deliberately does not link a phone account to an email one (founder
decision 2026-08-27, no account linking in v1). Two consequences follow, and they are what
shapes the scope:

1. A **pending phone invitation** on an SMS-free deployment would be permanently unclaimable
   — signing in by email mints a different account and leaves the membership stranded.
2. A **phone-only account** would be locked out entirely, with no recovery path that does not
   amount to account takeover.

Refusing phone identities at the API, on a deployment that was SMS-free from the first
request, means neither row is ever created. That is why §3.2 is required rather than a
convenience: without it, the UI-only version of this change quietly manufactures accounts
nobody can reach.

Hiding the UI is separately insufficient. `SmsService.sendSms` raises
`'SMS service credentials are not configured'` only at send time, inside `sendOtp`'s
try/catch, so a direct call to `POST /auth/otp/send` on an unconfigured deployment returns a
generic 500 `auth.otp.send_failed` today — a reachable endpoint reporting the wrong thing.

## 3. Decided behavior

**3.1 One flag, both halves.**
Root `.env.example` gains `SMS_ENABLED` in the existing SMS block (line ~50), documented as a
deploy-time decision with the §5 warning. `apps/core-api/.env.example` mirrors it;
`apps/pwa/.env.example` documents `NEXT_PUBLIC_SMS_ENABLED` for non-Docker local dev.
`apps/pwa/Dockerfile` gains `ARG NEXT_PUBLIC_SMS_ENABLED` beside the existing two;
`docker-compose.yml` passes it as `NEXT_PUBLIC_SMS_ENABLED: ${SMS_ENABLED}`.
Backend reads it once through a `isSmsEnabled()` exported from `SmsModule`; frontend reads it
once in a new `apps/pwa/src/config/features.config.ts`
(`export const smsEnabled = process.env.NEXT_PUBLIC_SMS_ENABLED !== 'false'`) — the literal
`process.env.NEXT_PUBLIC_…` reference must stay in that file for inlining to work.

**3.2 The API refuses, with coded errors.**
Following the `googleAuthorize` precedent:

| Endpoint | Response when disabled |
|---|---|
| `POST /auth/otp/send` | 503 `auth.sms.disabled` |
| `POST /auth/otp/verify` | 503 `auth.sms.disabled` |
| `PATCH /auth/profile/phone` | 503 `auth.sms.disabled` |
| `POST` invite carrying `phone` | 400 `agency.member.phone_invites_disabled`, raised in `resolveInviteIdentity` before any user row is created |

`getAvailableChannels` stops appending `NotificationType.SMS` when the flag is off. A
recipient with neither address nor an offered channel already falls through the existing
"No available channels found" warning with the in-app record intact; that path is unchanged.

**3.3 Login panel.**
`CHANNELS` is derived from the flag, so it holds `['email']` alone when SMS is off. With one
channel the segmented control does not render at all, and email is the initial `channel`.
Google sign-in is untouched. Below the email form, a collapsed disclosure —
"Signing in with a phone number?" — expands to explain that this workspace uses email sign-in
and that an invited colleague should ask their agency admin to re-send the invitation to
their email address. It renders only when the flag is off.

**3.4 Profile.** The phone row renders as a read-only value; the change button and
`PhoneChangeModal` are not rendered. `profile.modal.phone-change.tsx` stays in the tree — it
is the live component on every other deployment.

**3.5 Invite form.** `channel` is fixed to `email`, the segmented control and its `fieldset`
do not render, and the hint uses the existing `hintEmail` key.

**3.6 Copy.** New keys in `fa.json` first, then `en.json`: the login disclosure summary and
body under `login`. No key is removed — every existing phone string stays in use on
SMS-enabled deployments.

## 4. Scope

**In:**

- The flag: `.env.example` ×3, `apps/pwa/Dockerfile`, `docker-compose.yml`,
  `apps/pwa/src/config/features.config.ts`, `isSmsEnabled()` in `SmsModule`.
- Backend refusals in `auth.controller.ts`, `agency.member.service.ts`,
  `user-resolver.service.ts`.
- Frontend conditionals in the login panel, profile page, and invite form.
- Translation keys for the login disclosure, `fa.json` then `en.json`.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Linking or migrating existing phone-only accounts | The flag is a fresh-deployment decision (§5); there is no such account to migrate on a deployment that never had SMS |
| A "re-invite by email" action on the members list | §3.2 means a phone-identified membership cannot exist on these deployments; building the rescue for a state that cannot occur is scope invented from a hypothetical |
| Flipping the flag without a rebuild | Deployment-level property; the repo builds from source per deployment |
| A general `GET /auth/config` capability endpoint | Would be the right home for the separate bug that the Google button renders even when `googleOAuth.isConfigured` is false. Real, but a different outcome and a different review |
| Renaming `SmsTemplate` / `SmsContent` | Pre-existing naming debt recorded in `notifications.md`; touches every escalating call site |
| The crawler OTP login flow | Different system — the crawled site's login, not our provider |
| Notification preferences | Deliberately absent at MVP (`notifications.md`) |

## 5. Decisions and blockers

None — this brief is decision-complete. Both open questions were answered on 2026-08-28:

- **Blast radius: fresh deployments only.** `SMS_ENABLED=false` is a deploy-time decision and
  must not be flipped on a deployment that already has phone accounts — doing so locks those
  accounts out with no recovery path. This warning belongs in `.env.example` beside the
  variable, not only in a commit message.
- **Login UX: hide the phone channel and add a disclosure** (§3.3), rather than removing it
  silently or rendering a permanently disabled tab.

## 6. Verification bar

Run each half twice — once with `SMS_ENABLED=false`, once with the variable absent — and
prove the second is unchanged. Frontend checks are rendered (Playwright), API checks are
separate requests, per `AGENTS.md` §"Runtime validation".

- With the flag off, `/login` in both `fa` and `en` renders no phone/email segmented control,
  the email field is focused as the only identifier input, and the disclosure text is present
  in the DOM in the page's language.
- With the flag off, `POST /auth/otp/send` returns 503 with code `auth.sms.disabled`, not 500
  `auth.otp.send_failed`.
- With the flag off, an invite request carrying `phone` returns 400
  `agency.member.phone_invites_disabled`, and no `UserEntity` row is created for that number.
- With the flag off, the invite form submits an email invitation successfully end to end and
  the new row appears in the members list as pending.
- With the flag off, `/dashboard/profile` renders the phone value with no change control, and
  the phone-change modal cannot be opened.
- With the variable **absent**, phone sign-in completes (OTP is logged to the API console in
  development), the login segmented control renders both channels, the invite form accepts a
  phone number, and the profile change button opens the modal.
- `pnpm --filter core-api lint` and `pnpm --filter pwa lint` pass; inspect the diff for
  auto-fixes to untouched files.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | `docs/engine/notifications.md` §"Channels" — one sentence that SMS is a per-deployment capability and an SMS-free deployment offers email and in-app only. Coordinate with the uncommitted edits already in that file |
| Milestone status, blocker, or next step | none — this is configuration capability, not epic progress |
| Product scope, priority, or gate | none |
