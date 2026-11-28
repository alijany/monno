# Partner sales

**Status:** §Partners (E10-1), §Agency offers (E10-2) and §Partner selection (E10-3) are
built. This document owns the durable contracts of the sales-partner channel; requirements
and references stay in [Partner Tour Sales](../discovery/partner-tour-sales.md), and scope in
`product/mvp.md` §E10. Later sections (storefront hosting and pages, attribution) are added
by the briefs that build them.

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
  `static`, `cdn`, `veravoy`, `drone`, `portainer`, `s3`, `s3-dev`, `webmail`,
  `iroonimarket`). Every existing `veravoy.com` DNS label belongs in it: a specific
  record wins over the `*` wildcard, so a storefront on that name would open the other
  service. Add a name when its record is created. The PWA does not copy the list; it
  learns a name is reserved from the availability check.
- **Unique:** across every partner row, whatever its status, enforced by a unique
  constraint. A rejected or suspended partner keeps its name.
- **Locked after first approval:** the slug is editable only while the application is
  `pending` or `rejected`. Changing it afterwards answers `partner.slug_locked`.

`GET /partners/slug-availability` answers instead of refusing —
`{available, reason?: 'format' | 'reserved' | 'taken'}` — and reports the caller's own
slug as available.

What the storefront at that address serves: [Storefront hosting and pages](#storefront-hosting-and-pages).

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

## Agency offers

An offer is an agency's terms for letting partners sell one of its tours (E10-2). Code lives
in `apps/core-api/src/partner-offer/`, and the my-tours card's "Partner sales" control in
the PWA.

- **One row per tour.** `PartnerOfferEntity.tour` is unique; closing and reopening reuse
  the row. `status` is `open` or `closed`.
- **Commission** is an integer `commissionBasisPoints` from 1 to 10000, never a float.
  `rateChangedAt` records when the current rate took effect (on opening and on every
  change). The panel takes a percentage with up to two decimals and sends basis points.
- **Earnings preview** is computed on the server as `floor(amount × bp / 10000)` per
  traveler at the tour's price range (`priceAmount`–`priceToAmount`), in whole toman.
  `GET …/partner-offer?basisPoints=` previews a rate that is still being typed.
- **Cancellation policy.** v1 has one policy, `standard_package_v1`: the Article 12 table
  in [Traveler cancels a predefined package](../discovery/partner-tour-sales.md#traveler-cancels-a-predefined-package).
  Its traveler-facing text is `partnerOffer.policy.standard_package_v1` in the PWA
  catalogs. Every transition from missing or closed to open requires `acceptPolicy: true`
  and records `policyAcceptedAt`/`By`; a rate change while open does not re-ask.
- **Who.** Any member reads the offer (`AGENCY_READ`). Opening, re-rating and closing need
  `PARTNER_OFFER_WRITE`, granted to `AGENCY_OWNER` only because opening commits the agency
  to commercial terms. It is not suspension-safe, so a suspended agency is refused.
- **Eligibility to open or re-rate**, checked in this order: the tour passes the
  public-listing query `publicVisibilityWhere()` (which also requires an active agency),
  else `partner_offer.tour_not_listed`; it is priced in `IRT`, else
  `partner_offer.currency_unsupported`; its `priceAmount` is known, else
  `partner_offer.price_unknown`.
- **Listed to partners** means `open` plus that same eligibility. Nothing closes an offer
  automatically: a tour that departs, leaves its source or loses its price keeps its open
  row and simply stops being listed, and the card says why using the listing's own reason.

Routes (agency-scoped, the agency resolved from membership; another agency's tour is 404):
`GET`/`PUT tours/me/:tourId/partner-offer` and `POST tours/me/:tourId/partner-offer/close`
(idempotent). Each my-tours item carries `partnerOffer: {status, commissionBasisPoints} | null`.

## Partner selection

What an approved partner promotes (E10-3). Code lives in `apps/core-api/src/partner-selection/`
and the PWA's `dashboard/partner` tabs "Offers", "My selection" and "Application", shown to
approved partners only.

- **Approved only.** Every route resolves the partner from the session user
  (`PartnerService.requireApproved`) and answers 403 `partner.not_approved` to any other
  status, including never having applied. Commission and earnings leave the API only on
  these routes, never on a public one.
- **Catalog** (`GET /partners/me/offers`) lists exactly the offers listed to partners,
  expressed once as a query in `partner-offer.listing.ts` (`listedOfferWhere`). It browses
  with the public listing's own filter builder (`publicTourWhere`) for `destination`,
  `departureFrom` and `departureTo`, is not filtered by content language, and pages with
  `limit`/`offset` (12 by default), soonest departure first. Earnings are the same
  server-computed per-traveler range as the agency's preview (`partnerEarningsRange`); the
  PWA formats but never computes money.
- **Selection** is one `PartnerSelectionEntity` row per `(partner, offer)`, with a relative
  `position` and `selectedAt`. `PUT /partners/me/selections/:offerId` appends and is
  idempotent; only adding a row requires the offer to be listed now
  (`partner.offer_not_listed`, 404). `DELETE` is idempotent. `PUT
  /partners/me/selections/order` takes the complete ordered id list and renumbers; a list
  that is not exactly the current selection (missing, extra or repeated) answers 409
  `partner.selection_mismatch` rather than guessing the intent of a stale client. Every
  change answers with the whole selection.
- **Unavailable rows stay.** A selected offer that closes or stops being listed keeps its
  row and position. `available` is decided by the catalog's own query, so a row is available
  exactly when the partner could find it in the catalog; `reason` explains a refusal in this
  order: `closed`, the tour's listing blocker (`departed`, `source-removed`),
  `agency_inactive`, `currency_unsupported`, `price_unknown`, else `not_listed`. Removing an
  unavailable row asks first in the PWA, because it cannot be re-selected while unlisted.
- **No limits, no notifications.** There is no selection cap and partners are not told when
  a selected offer closes; neither was decided.

## Storefront hosting and pages

An approved partner's storefront (E10-4) lives at `<slug>.<STOREFRONT_PARENT_HOST>`.

- **Delivery.** In production the boilerplate module `main-tenant-subdomains` routes every
  one-label subdomain of `veravoy.com` to the PWA with a DNS-01 wildcard certificate
  (`SETUP.md` §Tenant subdomains). The `*` DNS record is the switch that exposes it.
- **Host class.** The parent host is `DOMAIN`: Compose passes it to the PWA as the runtime
  variable `STOREFRONT_PARENT_HOST` (a bare `host[:port]`, never derived from the request)
  and as the build arg `NEXT_PUBLIC_STOREFRONT_PARENT_HOST`. It cannot differ, since the
  wildcard router serves `*.${DOMAIN}`. Unset turns storefronts off. `proxy.ts` treats a host
  that is exactly one slug-format label under it as a storefront: it negotiates the locale
  as on the main site, then rewrites internally to `/[locale]/s/<slug>/…`, keeping the
  browser URL and query. On any other host — the parent included — a `/s/…` path answers
  404, and a storefront host reaches only its own routes. The proxy never looks a slug up.
- **Public API** (`apps/core-api/src/storefront/`, unthrottled like `/public/tours`):
  - `GET /public/storefronts/:slug` returns `{slug, displayName, bio, channels}` for an
    `approved` partner; every other status, a reserved name or an unknown one is 404.
  - `GET /public/storefronts/:slug/tours` lists the partner's selections that pass
    `listedOfferWhere()`, in `position` order — the same rule that marks a row available
    in "My selection". One content language at a time, like `/public/tours`. Filters:
    `departureFrom`, `departureTo`, `originCityId`, and `priceMin`/`priceMax` in toman
    against the from-price. The response adds `origins`, the origin cities over the whole
    listing in that language, for the filter's choices.
  - `GET /public/storefronts/:slug/tours/:tourId` returns one listed selection, any
    language, else 404.
  - Tours use the public projection (`toPublicTour`) minus the agency's phone, Instagram
    handle and website. No commission, earnings or owner data is on any storefront route.
- **Pages.** Both are server-fetched so a missing storefront or tour is a real 404. The home
  shows the name, bio, selected tours and the disclosure (agency runs the tour; Veravoy
  handles booking, payment and support; the partner is an independent sales partner). The
  server renders the first unfiltered page; filters then read the API from the browser
  through the shared fetcher, so storefronts need an absolute `NEXT_PUBLIC_API_URL` —
  relative to a storefront host, `/api/v1` reaches the PWA, not the API. Its canonical is
  the storefront's own address, with `/en` for English. The tour page is `TourDetail` with `storefrontHref`: no agency contacts
  or request form, one absolute "View and book on Veravoy" link to the Veravoy tour page,
  which is also its canonical. A tour in the other language redirects to its own locale.
  The shell carries no main-site navigation; footer links are absolute on
  `publicSiteOrigin()`.
- **Dashboard links.** The approved partner copies the storefront address and, per
  available selection, `<storefront>/tours/<id>`. The PWA builds them from
  `NEXT_PUBLIC_STOREFRONT_PARENT_HOST` with the dashboard's own scheme.
- **Not yet.** Partner attribution on the Veravoy action is brief 029; templates and themes
  are 030–031. Storefronts have no sitemap entries.
