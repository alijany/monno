# Task — List the agencies the caller belongs to, by name

**Written:** 2026-08-18 · **Backlog:** none — `docs/engine/e4-agency-shell.md` §6, "Select among multiple agency memberships"
**Depends on:** nothing
**Source:** Approved UX design pass, 2026-08-18 (agency selection in the dashboard nav)

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns its queue
status. A `ready` brief is decision-complete; unresolved choices make it `blocked`.

## 0. Working set

**Read:** `apps/core-api/AGENTS.md`; `agency.members.controller.ts`, `agency.member.service.ts`,
`agency.module.ts`, `dtos/agency-member.dto.ts`, `guards/agency-context.guard.ts`.
**Do not read:** the pwa app, `docs/crawler/`, the extraction and publishing modules. No
frontend work belongs to this brief.

**Files and precedents.**

```text
apps/core-api/src/agency/agency.members.controller.ts   Closest precedent: a thin agency controller that maps role rows to a whitelisted response
apps/core-api/src/agency/agency.member.service.ts       Where the query belongs; already owns listMembers/getUserRole
apps/core-api/src/agency/dtos/agency-member.dto.ts      Precedent for the response interface + a to*Response mapper
apps/core-api/src/agency/agency.module.ts               Controller order is load-bearing; see the existing comment above `controllers`
apps/core-api/src/agency/agency.controller.ts:116       `@Get(':id')` — the route this one must be registered ahead of
```

**Task-specific invariants.**

- **This route must not use `@AgencyScoped()`.** That chain runs `AgencyContextGuard`, which
  throws `400 «آژانس موردنظر را انتخاب کنید.»` for a caller with two or more memberships —
  precisely the caller this endpoint exists to serve. `JwtAuthGuard` alone.
- Only rows with an `agency` **and** `invitationStatus === ACCEPTED` may appear. The context
  guard accepts nothing else, so listing a pending invitation would hand the panel an option
  that answers `404` when chosen.
- Never serialize `AgencyEntity`. `notes` is our internal record about the agency — the same
  whitelist rule already stated in `dtos/agency-me.dto.ts` above `MyAgencyResponse`.
- `jwt.strategy` already populates `user.roles`, so the membership rows are in memory; only
  the agency names need loading.

## 1. Outcome

A signed-in user can be shown the agencies they belong to, by name, with their role in each.
Today the panel receives membership rows carrying a bare id (`"agency": 4`, confirmed against
the running API), which is enough to send `X-Agency-Id` but not enough to render a chooser.

## 2. Evidence and reason

`GET /auth/profile` on the running API for the dev admin returns:

```json
"roles": [
  { "id": 1,  "role": "admin",        "agency": null, "invitationStatus": "accepted" },
  { "id": 13, "role": "agency_owner", "agency": 4,    "invitationStatus": "accepted" }
]
```

`[OBSERVED]` The id is present and the name is not. Because the ids are already there, the
panel can set the correct header on its very first request without waiting for this endpoint
— so this route supplies **display labels only** and is deliberately not on the critical path
of the first paint. That is why it stays a small separate read rather than an enrichment of
the profile response, which would otherwise need a new DTO to avoid leaking internal agency
fields.

`[OBSERVED]` The header contract itself already works end to end:

```
GET /agencies/me  x-agency-id: 4    → agency 4
GET /agencies/me  x-agency-id: 999  → 404 «آژانس یافت نشد.»
```

## 3. Decided behavior

Add `GET /agencies/memberships`, authenticated with `JwtAuthGuard` only.

Response:

```json
{ "items": [ { "agencyId": 4, "name": "deno", "status": "active", "role": "agency_owner" } ] }
```

- `status` is `AgencyStatus`, so the panel can mark a suspended agency in the chooser.
- `role` is the caller's role in that agency (`agency_owner` | `agency_member`).
- Sorted by `name`, so the chooser's order is stable between loads.
- Empty `items` for a user with no membership — an ordinary onboarding state, not a `404`.

Structure it as a new `AgencyMembershipsController` plus a `listMyMemberships(user)` method on
`AgencyMemberService`, following how `AgencyMembersController.list` delegates and maps. Put
the response interface and its mapper in `dtos/agency-member.dto.ts` beside
`MyMembershipResponse`.

Register the new controller **ahead of `AgencyController`** in `agency.module.ts`, for the
reason the existing comment there already gives: `agencies/:id` would otherwise swallow
`agencies/memberships` and fail it through `ParseIntPipe`. Extend that comment to name the
new route rather than adding a second one.

## 4. Scope

**In:**

- `AgencyMembershipsController` at `agencies/memberships`, `JwtAuthGuard` only.
- `AgencyMemberService.listMyMemberships`.
- Response interface + mapper in `dtos/agency-member.dto.ts`.
- Controller registration and the amended ordering comment in `agency.module.ts`.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Any pwa change | `agency-context-switcher.md` owns every frontend edit and depends on this brief |
| Changing `/auth/profile`'s shape | The ids it already returns are sufficient; reshaping it would need a whitelisting DTO for a surface used everywhere |
| Relaxing or re-ordering `AgencyContextGuard` | The 400 is the correct contract; the panel is what has to answer it |
| Exposing pending invitations | The context guard rejects them, so an option built from one is a guaranteed 404 |

## 5. Decisions and blockers

None — this brief is decision-complete.

## 6. Verification bar

- `curl -s /api/v1/agencies/memberships -H "Authorization: Bearer <admin token>"` returns
  `{"items":[{"agencyId":4,"name":"deno","status":"active","role":"agency_owner"}]}` — the
  route resolves and is **not** parsed as `agencies/:id` (a `400`/`ParseIntPipe` error is the
  failure signal for the registration order).
- The same call without an `Authorization` header returns `401`.
- No response field beyond `agencyId`, `name`, `status`, `role` appears in the body — in
  particular no `notes`.
- Regression: `GET /agencies/me`, `GET /agencies/me/members` and `GET /agencies/:id` all still
  answer as they do today; the new controller must not shadow them.
- `pnpm --filter core-api lint` passes.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | `docs/engine/e4-agency-shell.md` §2.8 — one line that membership is now readable by name, and why the route is outside the `@AgencyScoped` chain |
| Milestone status, blocker, or next step | none |
| Product scope, priority, or gate | none |
