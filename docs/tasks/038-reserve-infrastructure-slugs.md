# Task — Keep partners from claiming storefront names that already belong to Veravoy hosts

Filename: `038-reserve-infrastructure-slugs.md`.

**Written:** 2026-11-28 · **Product backlog:** E10-1 / E10-4 (`docs/product/mvp.md` §E10)
**Depends on:** nothing (024's slug rules and 028's storefronts are on `main`).
**Lands in:** this repository — see `AGENTS.md` §Boilerplate and derived projects
**Source:** founder instruction 2026-11-28 to queue this before the next `prd` release,
from the 028 hand-off finding that `veravoy.com` already has DNS records on these labels.

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns whether it
is queued or in the backlog. A `ready`/`decision-complete` brief has no unresolved choice;
unresolved choices make it `blocked`.

## 0. Working set

**Read:** `apps/core-api/AGENTS.md`; `apps/core-api/src/partner/partner.constants.ts`;
`docs/engine/partner-sales.md` §Storefront slug. **Do not read:** storefront pages, the
proxy, DNS or Traefik setup — nothing outside the reserved list changes.

**Files and precedents.**

```text
apps/core-api/src/partner/partner.constants.ts   RESERVED_PARTNER_SLUGS — the single list; partnerSlugProblem() reads it
apps/core-api/src/partner/dtos/partner.dto.ts    @IsNotIn([...RESERVED_PARTNER_SLUGS]) on apply and update — follows the list
apps/core-api/src/storefront/storefront.service.ts  requireStorefront() answers 404 for any reserved name — follows the list
```

**Task-specific invariants.**

- The list stays the only copy. The PWA learns "reserved" from
  `GET /partners/slug-availability`; do not add a PWA copy.
- Production has no partner rows yet (`partner_entity` does not exist there as of
  2026-11-28), so no existing partner can already hold a newly reserved name. Re-check
  the dev DB only; do not touch production.

## 1. Outcome

A partner can no longer apply with, or change to, a storefront name that already points at
a Veravoy service — `drone`, `portainer`, `s3`, `s3-dev`, `webmail` or `iroonimarket`. A
specific DNS record wins over the `*` wildcard, so a storefront on one of these names
would have opened that service instead of the partner's page.

## 2. Evidence and reason

Observed in the `veravoy.com` Cloudflare zone (2026-11-28): A/CNAME records for
`drone`, `portainer`, `s3`, `s3-dev`, `webmail`, `mail`, `www`, plus `iroonimarket` (with
`drone.iroonimarket`, `s3.iroonimarket`, `www.iroonimarket` under it). `www` and `mail` are
already reserved; the other six are not.

## 3. Decided behavior

Append `drone`, `portainer`, `s3`, `s3-dev`, `webmail` and `iroonimarket` to
`RESERVED_PARTNER_SLUGS`. No other code changes: the DTO validators, the availability check
and the storefront API all read the list.

## 4. Scope

**In:** the six names in `RESERVED_PARTNER_SLUGS`; the reserved list in
`docs/engine/partner-sales.md` §Storefront slug.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Checking new slugs against live DNS | No observed need; the list is the contract. |
| Reserving every future infrastructure label in advance | Add names when a record is created. |
| Adding the `*` DNS record | Founder-held until booking exists (033–035). |

## 5. Decisions and blockers

None — this brief is decision-complete.

## 6. Verification bar

Against `http://localhost:4000/api/v1`:

- `GET /partners/slug-availability?slug=<name>` answers `{available: false, reason:
  'reserved'}` for each of the six names and for `S3-Dev` (normalized first).
- `POST /partners/me` (apply) or `PATCH /partners/me` with one of them answers 400
  validation, not 201/200.
- `GET /public/storefronts/s3-dev` answers 404.
- Regression: `GET /partners/slug-availability?slug=sara-travels` for its owner and an
  unused name such as `travel-desk` still answer available as before.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | `docs/engine/partner-sales.md` §Storefront slug — the reserved list and that infrastructure DNS labels belong in it. |
| Milestone status, blocker, or next step | None. |
| Product scope, priority, or gate | None. |
