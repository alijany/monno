# Partner sales

**Status:** §Partners is built (E10-1). This document owns the durable contracts of the
sales-partner channel; requirements and references stay in
[Partner Tour Sales](../discovery/partner-tour-sales.md), and scope in
`product/mvp.md` §E10. Later sections (agency offers, partner selection, storefront
hosting and pages, attribution) are added by the briefs that build them.

## Partners

A partner is a person Veravoy has approved to promote agency tours. Code lives in
`apps/core-api/src/partner/` and the PWA pages `dashboard/partner` (applicant) and
`dashboard/partners` (admin queue).

### Not a role

Partnership is a row, not a `Role` value and not a `RolesEntity` row. `PartnerEntity.owner`
is the one answer to "who acts for this partner", unique per user, so each user has at most
one partner. Every applicant route (`/partners/me`, `/partners/slug-availability`)
resolves the partner from the session user and takes no id, so a forgotten check finds
nothing instead of someone else's row — the same fail-closed rule as agency scoping. The
admin routes (`GET /partners`, `GET /partners/:id`, `PATCH /partners/:id/status`) are
platform-admin only.

Identity evidence in v1 is the owner's verified sign-in account; there is no document
upload. Only `approved` partners may appear anywhere except to their owner and to admins.

### Application

An application holds a display name (≤80), an optional bio (≤500), 1–5 declared channels
(`website`, `instagram`, `telegram`, `youtube` or `other`, each an http(s) URL ≤300,
stored as JSON) and an audience description (≤1000). A user applies once; a second
application answers `partner.already_applied`.

### Storefront slug

The slug becomes the DNS label of `{slug}.veravoy.com`
([decision 2](../discovery/partner-tour-sales.md#decisions-of-record-2026-11-27)).

- **Format:** 3–30 characters of `a–z`, `0–9` and `-`, with no leading, trailing or
  doubled hyphen. Input is trimmed and lower-cased before any check.
- **Reserved:** `RESERVED_PARTNER_SLUGS` in `partner.constants.ts` is the single list
  (`www`, `api`, `admin`, `app`, `pay`, `support`, `mail`, `staging`, `help`, `status`,
  `static`, `cdn`, `veravoy`). The PWA does not copy it; it learns a name is reserved
  from the availability check.
- **Unique:** across every partner row, whatever its status, enforced by a unique
  constraint. A rejected or suspended partner keeps its name.
- **Locked after first approval:** the slug is editable only while the application is
  `pending` or `rejected`. Changing it afterwards answers `partner.slug_locked`.

`GET /partners/slug-availability` answers instead of refusing —
`{available, reason?: 'format' | 'reserved' | 'taken'}` — and reports the caller's own
slug as available.

### States

| From | Decision or event | To |
|---|---|---|
| — | applicant applies | `pending` |
| `pending` | admin approves | `approved` |
| `pending` | admin rejects (note required) | `rejected` |
| `rejected` | applicant edits | `pending`, with a new `appliedAt` |
| `approved` | admin suspends (note required) | `suspended` |
| `suspended` | admin reinstates | `approved` |

Any other admin decision answers `partner.invalid_transition`; in particular a rejection
re-enters review only through the applicant's edit. Because no transition returns from
`approved`/`suspended` to the application states, "has this partner ever been approved?"
is answered by the status alone — the slug lock needs no column of its own. For the same
reason, a `pending` row that carries a decision was last rejected.

The applicant may edit only while `pending` or `rejected`; otherwise the edit answers
`partner.not_editable` (or `partner.slug_locked` when it changes the slug).

### Review note

Each decision replaces `reviewNote`, `reviewedBy` and `reviewedAt`; a decision with no note
clears the previous one, so a reinstatement never keeps showing the suspension's reason.
The note is written for the applicant: they see it with a rejection or a suspension, and
the review UI says so. Admins see the latest note in every status.
