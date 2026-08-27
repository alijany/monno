# Task — Offer email sign-in beside phone sign-in on the login panel

**Written:** 2026-08-27 · **Product backlog:** none
**Depends on:** `2026-08-27-email-transport-and-email-otp-signin.md` landed
**Source:** Founder decision, 2026-08-27 email/Google authentication study

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns whether it
is queued or in the backlog. A `ready`/`decision-complete` brief has no unresolved choice;
unresolved choices make it `blocked`.

## 0. Working set

**Read:** `apps/pwa/AGENTS.md`; `docs/engine/localization.md`; and the login, auth-context
and message-catalog files named below. **Do not read:** backend auth internals beyond the
two endpoint shapes this brief calls, the notification module, the Instagram connection UI,
or `docs/archive/`.

**Files and precedents.**

```text
apps/pwa/src/components/auth/auth.component.modal.tsx
  the two-step panel to extend; `step` state, react-hook-form + zodResolver per step,
  pendingAction gating, resend, and the `<bdi dir="ltr">` treatment of an identifier
  interpolated into Persian copy
apps/pwa/src/components/auth/auth.api.client.ts
  useRequestOtpMutation attaches useLocale() so no screen has to remember the language;
  the email hooks must do the same
apps/pwa/src/components/auth/auth.context.provider.tsx
  AuthContextType, sendOtp / verifyOtpAndLogin, storeAuthTokens, error handling
apps/pwa/src/messages/fa.json
  the `login` namespace; fa.json is the type source and is edited first
apps/pwa/src/messages/en.json
  the mirror catalog
apps/pwa/src/ui/atoms
  the Input and Button atoms already used by this panel
```

**Task-specific invariants.**

- No language switcher, and no new locale signal. The panel reports the already-negotiated
  locale exactly as `useRequestOtpMutation` does today.
- An email address renders left-to-right inside the Persian layout. Use `dir="ltr"` on the
  input and wrap the address in `<bdi dir="ltr">` wherever it is interpolated into copy —
  the same treatment `otp.description` already gives a phone number.
- The email code is six digits; the phone code is four. Each step validates its own length.
- `normalizeDigits` applies to codes, not to email addresses. Do not run an address through
  Persian-numeral normalisation.

## 1. Outcome

On `/login`, a visitor chooses between a mobile number and an email address, receives a
one-time code on whichever they picked, and completes sign-in in the same two-step panel.
Both routes land on the same destination logic that phone sign-in uses today, and the whole
flow reads correctly in Persian and English.

## 2. Evidence and reason

Observed: `auth.component.modal.tsx` hard-codes a single identity. Its state is
`useState<'phone' | 'otp'>`, `phoneNumber` is a bare string, and both zod schemas and every
`login.phone.*` key assume an Iranian mobile pattern (`/^09\d{9}$/`). There is no seam for a
second channel; adding one means introducing the channel as state rather than bolting a
second form beside the first.

Observed: `AuthContextType` exposes `sendOtp(phoneNumber)` and
`verifyOtpAndLogin(phoneNumber, otp)`. Both are phone-shaped in their signatures, so the
email path needs its own pair rather than a widened one — widening them would make every
existing caller's argument ambiguous at the call site.

Observed: `useRequestOtpMutation` attaches `useLocale()` inside the hook precisely so no
screen decides the language of an out-of-band message. The email hook must preserve that
property; the backend has no other way to learn which language to write in.

## 3. Decided behavior

**Channel state.** Introduce `channel: 'phone' | 'email'` alongside the existing `step`.
The panel presents the two as a labelled control at the top of the first step — a segmented
two-button control, not a dropdown, so both options are visible without interaction.
Switching channel resets the first-step form, clears any error and notice, and stays on
`step: 'phone'` (the identifier step). Phone is the default for every visitor.

Rename the identifier step from `'phone'` to `'identifier'` so the state name stops implying
one channel; keep `'otp'` as-is.

**Validation.** Keep the existing phone schema untouched. Add an email schema using zod's
`.email()` with a `login.email.formatError` message, and a six-digit code schema for the
email path. Build each schema in the same `useMemo` idiom already used, keyed on `t`.

**Context and hooks.** Add to `auth.api.client.ts`, mirroring the phone pair including the
`useLocale()` attachment:

- `useRequestEmailOtpMutation` → `POST /auth/email/otp/send`, body `{ email, locale }`;
- `useVerifyEmailOtpMutation` → `POST /auth/email/otp/verify`, body `{ email, otp, deviceId? }`.

Add `sendEmailOtp(email)` and `verifyEmailOtpAndLogin(email, otp)` to `AuthContextType` and
its provider, reusing `storeAuthTokens` and the existing error handling verbatim. Both
return the same shapes as their phone counterparts, so the panel's post-login destination
logic — `redirect` param, then `isNewUser ? '/dashboard/agency' : '/dashboard'` — is shared
rather than duplicated.

**Copy.** Add a `login.email` block to `fa.json` first, then mirror it in `en.json`:
`label`, `placeholder`, `hint`, `submit`, `submitting`, `requestError`, `formatError`, and a
`login.channel` block with `phone` and `email` labels plus an accessible group label. Reuse
the existing `login.otp.*` keys for the code step; add only `login.otp.descriptionEmail` for
the sentence naming the address instead of the number, and `login.otp.minErrorEmail` for the
six-digit rule.

The three `login.modes.*` intros currently promise an SMS ("کد یک‌بارمصرف برای همین شماره
پیامک می‌شود"). Reword them so they do not name a delivery channel before the visitor has
chosen one.

**Resend and back.** Both work on the active channel. `handleBackToIdentifier` returns to the
identifier step with the chosen channel preserved.

## 4. Scope

**In:**

- `apps/pwa/src/components/auth/auth.component.modal.tsx` — channel state, the segmented
  control, the email form, per-channel schemas and submit handlers.
- `apps/pwa/src/components/auth/auth.api.client.ts` — the two email hooks.
- `apps/pwa/src/components/auth/auth.context.provider.tsx` — the two context methods.
- `apps/pwa/src/messages/fa.json` then `en.json` — the `login.email`, `login.channel` and
  two `login.otp.*` additions, plus the `login.modes.*` rewording.

**Out:**

| Deferred | Why it stays out |
|---|---|
| The "Continue with Google" button | Owned by `2026-08-27-google-signin.md`, which edits this same component — see the collision note in the queue |
| `crawler.component.otp-login-modal.tsx` | A different, operator-facing OTP surface with no email equivalent |
| Changing an account's email from the profile screen | No approved surface; `PATCH /auth/profile/phone` has no email counterpart |
| Showing which channels an account already has | Requires a profile contract this brief does not add |
| Any change to the phone schema, its copy keys, or its four-digit code | Shipped and correct |

## 5. Decisions and blockers

None — this brief is decision-complete once its dependency lands.

## 6. Verification bar

Verify with Playwright against `http://127.0.0.1/`, in both locales.

- `/fa/login` renders the channel control with phone selected; the email option is reachable
  by keyboard and announces its state.
- Choosing email, submitting a valid address, and submitting the code logged by the backend
  reaches `/dashboard`. Take a snapshot at the identifier step and at the code step.
- `/en/login` does the same, and the code-step sentence names the address rather than a
  phone number.
- In `/fa/login`, the email input's text renders left-to-right, and the address interpolated
  into the code-step sentence is not visually reordered by the surrounding RTL text. A
  screenshot is the evidence.
- Submitting `not-an-email` shows `login.email.formatError` and issues no network request.
- A four-digit code on the email path is rejected client-side; a six-digit code on the phone
  path is likewise rejected.
- Regression: phone sign-in still completes in both locales, and `/login?intent=signup`
  still renders the signup copy.
- `pnpm --filter pwa lint` passes. Inspect the diff — the script can auto-fix.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | none — the identity contract is recorded by the dependency brief, not by its UI |
| Milestone status, blocker, or next step | none |
| Product scope, priority, or gate | none |
