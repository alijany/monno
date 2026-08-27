# Task — Let an agency invite a colleague by email address

**Written:** 2026-08-27 · **Product backlog:** none
**Depends on:** `2026-08-27-email-transport-and-email-otp-signin.md` and `2026-08-27-email-escalation-replaces-sms.md` landed
**Source:** Founder decision, 2026-08-27 email/Google authentication study — "We need to have invitations by email"

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns whether it
is queued or in the backlog. A `ready`/`decision-complete` brief has no unresolved choice;
unresolved choices make it `blocked`.

## 0. Working set

**Read:** `apps/core-api/AGENTS.md`; `apps/pwa/AGENTS.md`; `docs/engine/e4-agency-shell.md`
section 2.8 for what a membership row is; and the agency-member and members-UI files below.
**Do not read:** the notification dispatcher internals (the previous brief settled channel
selection), the Instagram module, crawler code, or `docs/archive/`.

**Files and precedents.**

```text
apps/core-api/src/agency/agency.member.service.ts
  invite() at line 166 — validates the phone, finds or creates the user stub at line 215,
  writes the pending RolesEntity, and notifies. acceptPendingInvitations() at line 284 is
  keyed on userId and needs no change
apps/core-api/src/agency/dtos/agency-member.dto.ts
  InviteAgencyMemberDto and AgencyMemberResponse; note that agency_owner is deliberately
  not an assignable role
apps/core-api/src/agency/agency.members.controller.ts
  the agency-scoped invite route and its permission
apps/core-api/src/agency/agency.notifier.ts
  notifyUser — the single place the agency domain notifies anyone
apps/core-api/src/auth/auth.service.ts
  the shared sign-in tail; every sign-in path calls acceptPendingInvitations through it
apps/pwa/src/app/[locale]/dashboard/agency/members/members.component.invite.tsx
  the invite form
apps/pwa/src/app/[locale]/dashboard/agency/members/members.api.ts
  the invite mutation
apps/pwa/src/app/[locale]/dashboard/agency/members/members.types.ts
  the member and invite shapes the list renders
```

**Task-specific invariants.**

- A membership row is a `RolesEntity` with `agency` set. Do not add a second invitation
  table, a token, or an accept link: signing in with the invited identity *is* the
  acceptance, which is the trust model the whole invitation flow rests on.
- Exactly one identity per invitation. An invite names a phone **or** an email, never both —
  two identifiers would mean two possible user rows for one invitation, and v1 does not link
  accounts.
- `agency_owner` stays unassignable through this route.
- Notification failure must never fail the invitation. Every path in `agency.notifier.ts`
  swallows and logs; call sites do not wrap.

## 1. Outcome

An agency owner invites a colleague by email address from the members screen. The colleague
receives the invitation email in the recorded language, signs in with that address — by
email code or by Google — and lands inside the agency with the invited role already accepted,
exactly as a phone-invited colleague does today.

## 2. Evidence and reason

Observed: `agency.member.service.ts` invite() is phone-only from top to bottom. It parses
with `parsePhoneNumberFromString(dto.phone, 'IR')`, resolves with
`this.users.findOne({ phone: phone.number })`, and creates the stub with
`{ phone: phone.number }`. `InviteAgencyMemberDto.phone` is a required
`@Length(3, 20)` string. An email-only colleague is unreachable through this route.

Observed: `acceptPendingInvitations(userId)` is keyed on the user id, not on any identifier.
Once the first brief in this series routed every sign-in path through the shared tail that
calls it, an email or Google invitee is claimed correctly with no change to acceptance logic
at all. That is worth stating in the brief because it is the part an implementer is most
likely to rebuild unnecessarily.

Observed: the invitation is already an escalating event
(`agency.member.service.ts:257`, `escalate: true`) carrying
`SmsTemplate.AGENCY_INVITATION`. After the escalation brief, an invitee whose row has an
email receives that copy as email automatically — so the delivery half of this feature is
already built and this brief must not re-implement it.

Observed: `AgencyMemberResponse` exposes `phone?: string`, and the members list renders it as
the identity of a not-yet-joined invitee. An email invitee would render with a blank
identity column unless the response carries the address.

## 3. Decided behavior

**DTO.** Change `InviteAgencyMemberDto` so `phone` becomes optional and an optional `email`
joins it, with a validator that requires exactly one of the two. Reject both-present and
both-absent with a coded 400 (`agency.invite.identity_required`), following the coded
exception convention already used in this service.

**Service.** Split the identity resolution at the top of `invite()` into two branches that
converge on the existing logic:

- phone → unchanged: validate with `libphonenumber-js`, find by `phone`, create the stub with
  `{ phone }`;
- email → normalise (lowercase, trim), validate the format, find by `email`, create the stub
  with `{ email }` and no `emailVerifiedAt` — the address is unproven until they sign in with
  it.

Everything after resolution — the duplicate-membership check, the pending `RolesEntity`, the
`description` line, the notifier call and the log — stays as it is and operates on the
resolved user.

The `description` currently reads `Invited by ${actor.name ?? actor.phone}`. Make the actor
fallback `actor.name ?? actor.phone ?? actor.email`, so an email-identified owner does not
inscribe `undefined` into the row.

**Notification.** No change. The invitation already escalates with
`SmsTemplate.AGENCY_INVITATION`'s parameters, and the previous brief's dispatcher sends it as
email when the invitee's row carries an address. Confirm this by observation rather than by
adding a channel argument.

**Response.** Add `email?: string` to `AgencyMemberResponse` beside `phone`, and populate it
from the user row.

**Frontend.** In `members.component.invite.tsx`, add a phone/email choice using the same
two-button segmented pattern the login panel adopted, submitting whichever field is active.
The members list renders `phone ?? email` as the invitee's identity, with the address in
`<bdi dir="ltr">`. Add the copy to `fa.json` first, then `en.json`, under the existing
members namespace, including the message for `agency.invite.identity_required`.

**Platform invitations stay phone-only.** `UserService.inviteUserByRole` is the admin path
for platform roles, not agency membership, and no approved scope asks for email there.

## 4. Scope

**In:**

- `apps/core-api/src/agency/dtos/agency-member.dto.ts` — the either/or identity and the
  response field.
- `apps/core-api/src/agency/agency.member.service.ts` — branch resolution in `invite()` and
  the actor-description fallback.
- `apps/pwa/src/app/[locale]/dashboard/agency/members/` — the invite form, the API shape, and
  the identity column in the list.
- `apps/pwa/src/messages/fa.json` then `en.json` — the members-namespace additions.

**Out:**

| Deferred | Why it stays out |
|---|---|
| `UserService.inviteUserByRole` and platform-role invitations | A different route with a different audience; no approved scope |
| Any accept/reject link, invitation token, or invitation entity | Signing in with the invited identity is the acceptance, by design |
| Re-sending or revoking an invitation | Not built for phone invitations either; adding it here would be new scope, not parity |
| Inviting one person by both phone and email | Two identifiers imply two possible rows, and v1 does not link accounts |
| Changing how invitations are notified | Owned by the escalation brief; this brief must consume it unchanged |
| Backfilling the identity column for existing invitations | Existing rows are phone-identified and already render |

## 5. Decisions and blockers

None — this brief is decision-complete once its dependencies land.

## 6. Verification bar

- From the members screen as an agency owner, invite a colleague by email. The response is
  2xx and the members list shows a pending row whose identity column renders the address
  left-to-right inside the Persian layout.
- Exactly one `SYSTEM` notification row and one `EMAIL` row are written for the invitee, and
  no `SMS` row. The email arrives with the invitation copy and a link into the panel.
- Signing in as that colleague with an email one-time code lands them in the agency: their
  membership reads `accepted` with the invited role, and the agency chooser offers it. This
  is the acceptance path and is the core assertion of the brief.
- Repeat the acceptance check with Google sign-in if `2026-08-27-google-signin.md` has landed;
  if it has not, state that in the hand-off rather than claiming coverage.
- Submitting the invite with both phone and email, and with neither, is refused with
  `agency.invite.identity_required` rendered in both locales.
- Inviting an email that already has a pending membership in the same agency hits the
  existing duplicate path and does not create a second row.
- Regression: inviting by phone still works end to end and still escalates by SMS when that
  invitee has no email address.
- Regression: `agency_owner` is still refused by this route.
- `pnpm --filter core-api lint` and `pnpm --filter pwa lint` pass.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | `docs/engine/e4-agency-shell.md` section 6 — the team-members contract, which currently describes invitation by phone number |
| Milestone status, blocker, or next step | `docs/e2-state.md` only if a stated next step changes |
| Product scope, priority, or gate | none |
