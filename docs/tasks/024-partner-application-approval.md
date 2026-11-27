# Task — Let people apply as sales partners and let admins approve them

Filename: `024-partner-application-approval.md`.

**Written:** 2026-11-27 · **Product backlog:** E10-1 (`docs/product/mvp.md` §E10)
**Depends on:** nothing
**Lands in:** this repository — see `AGENTS.md` §Boilerplate and derived projects
**Source:** founder decisions 2026-11-27,
`docs/discovery/partner-tour-sales.md` §Decisions of record and §Agency offers and partner
storefronts (partner approval bullet)

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns whether it
is queued or in the backlog. A `ready`/`decision-complete` brief has no unresolved choice;
unresolved choices make it `blocked`.

## 0. Working set

**Read:** `docs/discovery/partner-tour-sales.md` §Decisions of record (items 1–2) and the
partner bullet of §Agency offers and partner storefronts; the precedents below.
**Do not read:** tour, crawler, extraction, Instagram or lead code; payments and billing
engine docs; `docs/archive/`.

**Files and precedents.**

```text
apps/core-api/src/agency/agency.entity.ts           status enum + review fields precedent
apps/core-api/src/agency/agency.controller.ts       @Roles(Role.ADMIN) list and PATCH :id/status review precedent
apps/core-api/src/agency-inquiry/                    public/admin split and bounded-field DTO precedent
apps/core-api/src/roles/roles.constants.ts           Role enum — do NOT add a partner role
apps/pwa/src/app/[locale]/dashboard/agencies/        admin list + review modal precedent
apps/pwa/src/app/[locale]/for-agencies/agency-inquiry.component.form.tsx
                                                     application form layout and copy precedent
apps/pwa/src/components/dashboard/dashboard.constants.route-groups.tsx
                                                     RouteItems / RouteGroups (role-filtered nav)
```

**Task-specific invariants.**

- A partner is not a role. Add no `Role` value and no `RolesEntity` row. Ownership is
  `PartnerEntity.owner`, with one partner per user. Applicant routes resolve the partner
  from `@CurrentUser()`, never from a path or body id, so a forgotten check fails closed.
  This mirrors the agency rule.
- The slug becomes the DNS label of `{slug}.veravoy.com`:
  - Format: 3–30 characters of `a–z`, `0–9` and `-`; no leading, trailing or doubled
    hyphen. Input is lower-cased before validation.
  - Uniqueness: unique across all partner rows, whatever their status.
  - Reserved names: `www`, `api`, `admin`, `app`, `pay`, `support`, `mail`, `staging`,
    `help`, `status`, `static`, `cdn`, `veravoy`. Keep the list as one exported constant
    in the partner module.
  - Mutability: changeable only before the first approval; it never changes after that.
- Only `approved` partners appear anywhere except to their owner and to admins.

## 1. Outcome

A signed-in user can apply to the partner program. They declare who they are, the channels
they promote through and their audience, and choose a storefront name. An administrator
reviews applications in a queue. They approve, or reject with a note the applicant can act
on, and can later suspend and reinstate a partner. The applicant always sees their current
status.

## 2. Evidence and reason

Observed: no partner concept exists. `Role` holds `admin`, `user`, `agency_owner` and
`agency_member`. The discovery decision requires Veravoy to approve partners on identity,
control of the declared channel, audience relevance and accuracy of past promotions. Every
later partner brief (025–031) needs an approved partner and its slug.

## 3. Decided behavior

1. **Entity.** `PartnerEntity` extends the ORM base with:
   - `owner` (`UserEntity`, unique);
   - `slug`;
   - `displayName` (≤80) and optional `bio` (≤500);
   - `channels`: JSON array of 1–5 `{type, url}` entries. `type` is one of `website`,
     `instagram`, `telegram`, `youtube` or `other`; `url` is ≤300 characters and http(s)
     only;
   - `audienceDescription` (≤1000);
   - `status`: `pending`, `approved`, `rejected` or `suspended`;
   - `reviewNote`, `reviewedBy`, `reviewedAt`, `appliedAt`.

   Identity evidence in v1 is the owner's verified sign-in account. There is no document
   upload.
2. **Applicant API** (JWT, `formPipes`):
   - `GET /partners/me` returns 404 when there is no application.
   - `POST /partners/me` applies. A second application answers 409
     `partner.already_applied`.
   - `PATCH /partners/me` edits while `pending` or `rejected`. Editing a rejected
     application returns it to `pending` and sets a new `appliedAt`.
   - `GET /partners/slug-availability?slug=` returns
     `{available, reason?: 'format' | 'reserved' | 'taken'}`.
   - Slug edits after the first approval answer `partner.slug_locked`.
3. **Admin API** (`@Roles(Role.ADMIN)`):
   - `GET /partners` lists with a `status` filter, limit/offset and per-status `counts`.
   - `GET /partners/:id` returns detail.
   - `PATCH /partners/:id/status` allows `pending→approved`, `pending→rejected`,
     `approved→suspended` and `suspended→approved`. Other transitions answer
     `partner.invalid_transition`.
   - Reject and suspend require a `reviewNote`. The note is shown to the applicant, so the
     review UI says so.
4. **PWA applicant page.** `/dashboard/partner` is visible to the `user` platform role. It
   renders one of these states:
   - no application: the application form, with live slug availability and the future
     storefront address shown as text;
   - `pending`: a summary with edit;
   - `rejected`: the reviewer's note and edit;
   - `approved`: the status and storefront address;
   - `suspended`: the note and how to contact support.
5. **PWA admin page.** `/dashboard/partners` holds the admin queue and review modal,
   following `dashboard/agencies`. It shows the declared channels as links, the audience
   text and the owner's account contact.
6. **Copy.** Strings go under a new `partner` namespace plus `dashboard.routes.partner` and
   `dashboard.routes.partners`, in `fa.json` first.

## 4. Scope

**In:** the partner module (entity, DTOs, applicant and admin controllers, service), the
reserved-slug constant, the two PWA pages, route items, and messages.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Partner program terms page and acceptance step | Legal content is not written; it is a launch prerequisite before approving real partners, not a build dependency. |
| Notifications on application or decision | Notification audiences are owned by `docs/engine/notifications.md`; not requested. |
| Offers, selection, storefront, attribution | Briefs 025–031. |
| Payout or bank details | Payouts belong to the founder-owned payments work. |
| Rules for agency staff acting as partners | No decision exists; do not add a restriction. |

## 5. Decisions and blockers

None — this brief is decision-complete.

## 6. Verification bar

- **Applying:** user A applies and gets 201 with `pending`. A second `POST` gets 409.
- **Slug validation:** slugs `api`, `Pay`, `a--b`, `ab` and `-x1` fail with a field error.
  A slug another user holds reports `taken`.
- **Access and approval:**
  - A non-admin gets 403 on `GET /partners`.
  - After an admin approves, `GET /partners/me` shows `approved`.
  - A slug change after approval answers `partner.slug_locked`.
- **Transitions:**
  - Reject without a note fails.
  - Approve on a `rejected` row answers `partner.invalid_transition`.
  - Applicant edits on a rejected row return it to `pending`.
- **Rendering:** every applicant state and the admin queue and modal render in `fa` (RTL)
  and `en` at 375px and 1280px.
- **Regression:**
  - An agency owner's navigation is otherwise unchanged.
  - Signed-out visitors cannot reach `/dashboard/partner`.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | Create `docs/engine/partner-sales.md` with §Partners (entity, slug rules, states, authorization), and add or repoint its row in `docs/README.md`. |
| Milestone status, blocker, or next step | None. |
| Product scope, priority, or gate | None. |
