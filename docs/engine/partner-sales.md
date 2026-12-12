# Partner sales

**Status:** §Partners (E10-1), §Agency offers (E10-2), §Partner selection (E10-3) and
§Bookings (E10-7, without payment) are built. This document owns the durable contracts of the sales-partner channel; requirements
and references stay in [Partner Tour Sales](../discovery/partner-tour-sales.md), and scope in
`product/mvp.md` §E10. Later sections are added by the briefs that build them.

## Partners

A partner is a person monno has approved to promote agency tours. Code lives in
`apps/core-api/src/partner/` and the PWA pages `dashboard/partner` (the applicant's application and
status; once approved, the partner's home) and
`dashboard/partners` (admin directory: every partner, searchable, with the pending queue as a filter)
and `dashboard/partners/:id` (admin detail: applicant, declaration, activity and the decision; it
replaced the review modal).

### Not a role

Partnership is a row, not a `Role` value and not a `RolesEntity` row. `PartnerEntity.owner`
is the one answer to "who acts for this partner", unique per user, so each user has at most
one partner. Every applicant route (`/partners/me`, `/partners/slug-availability`)
resolves the partner from the session user and takes no id, so a forgotten check finds
nothing instead of someone else's row — the same fail-closed rule as agency scoping. The
admin routes (`GET /partners`, `GET /partners/:id`, `PATCH /partners/:id/status`) are
platform-admin only. `GET /partners` takes `search` (display name, slug, or the owner's name,
phone or email), which also narrows the per-status counts. `GET /partners/:id` returns
`{ partner, activity }`; `activity` (`PartnerActivityService`) counts selected tours and
attributed bookings (all, and `paid`) and reports the storefront page's publish state.

Staff can also create a partner on someone's behalf (2026-12-04): `POST /partners` (admin)
takes the application fields plus an `owner`, either an existing account by `userId` or a
person by phone or email (found, or created unclaimed). It keeps the same rules as `apply`:
one partner per account (`partner.owner_has_partner`) and a free slug. It starts `pending`,
so approval stays a decision on the detail page. The admin form is
«افزودن همکار» on `dashboard/partners`, and it reuses the applicant's application form.
`PATCH /partners/:id/owner` corrects the owner's name, phone or email. Its rules match the
agency manager edit (`e4-agency-shell.md` §2.5), and both use `src/managed-account/`.

Identity evidence in v1 is the owner's verified sign-in account; there is no document
upload. Only `approved` partners may appear anywhere except to their owner and to admins.

### Application

An application holds a display name (≤80), an optional bio (≤500), 1–5 declared channels
(`website`, `instagram`, `telegram`, `youtube` or `other`, each an http(s) URL ≤300,
stored as JSON) and an audience description (≤1000). A user applies once; a second
application answers `partner.already_applied`.

### Storefront slug

The slug becomes the DNS label of `{slug}.monno.ir`; the parent host is configured per
deployment. This replaces the old brand domain in
[decision 2](../discovery/partner-tour-sales.md#decisions-of-record-2026-11-27).

- **Format:** 3–30 characters of `a–z`, `0–9` and `-`, with no leading, trailing or
  doubled hyphen. Input is trimmed and lower-cased before any check.
- **Reserved:** `RESERVED_PARTNER_SLUGS` in `partner.constants.ts` is the single list
  (`www`, `api`, `admin`, `app`, `pay`, `support`, `mail`, `staging`, `help`, `status`,
  `static`, `storage`, `cdn`, `monno`, `veravoy`, `drone`, `portainer`, `ci-v`,
  `s3`, `s3-dev`, `s3-v`, `webmail`,
  `iroonimarket`). Every existing parent-domain DNS label belongs in it: a specific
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
in `apps/core-api/src/partner-offer/`, and the "Partner sales" control on a tour's my-tours
page (`/dashboard/my-tours/[id]`) in the PWA.

- **One row per tour.** `PartnerOfferEntity.tour` is unique; closing and reopening reuse
  the row. `status` is `open` or `closed`.
- **Commission** is an integer `commissionBasisPoints` from 1 to 10000, never a float.
  `rateChangedAt` records when the current rate took effect (on opening and on every
  change). The panel takes a percentage with up to two decimals and sends basis points.
- **Earnings preview** is computed on the server as `floor(amount × bp / 10000)` per
  traveler at the tour's price range (`priceAmount`–`priceToAmount`), in whole toman. A
  foreign or mixed-currency price is converted at current rates first
  ([Mixed-currency prices](tour-variants-and-pricing.md#9-mixed-currency-prices)); without
  a current rate the preview is null.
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
  else `partner_offer.tour_not_listed`; its `priceAmount` is known, else
  `partner_offer.price_unknown`; the price converts whole to toman (IRT, or a foreign or
  mixed-currency price with current rates), else `partner_offer.currency_unsupported`.
  The partner listing query (`listedOfferWhere`) accepts any convertible currency; whether
  a rate is current is decided where money is computed.
- **Listed to partners** means `open` plus that same eligibility. Nothing closes an offer
  automatically: a tour that departs, leaves its source or loses its price keeps its open
  row and simply stops being listed, and the card says why using the listing's own reason.

Routes (agency-scoped, the agency resolved from membership; another agency's tour is 404):
`GET`/`PUT tours/me/:tourId/partner-offer` and `POST tours/me/:tourId/partner-offer/close`
(idempotent). Each my-tours item carries `partnerOffer: {status, commissionBasisPoints} | null`.

## Partner selection

What an approved partner promotes (E10-3). Code lives in `apps/core-api/src/partner-selection/`
and the PWA's approved-partner pages: `dashboard/partner` (home: storefront link, earnings totals,
recent sales and a start guide), `/tours` (the catalog), `/storefront` (the selection, in order,
above the design settings), `/sales` (§Partner commission) and `/application`. Each is offered and
rendered for approved partners only; anyone else is sent to `dashboard/partner` before a
`partners/me` request is made. The start guide's "shared" step is a device-local hint
(`localStorage`, per slug), not a record.

- **Approved only.** Every route resolves the partner from the session user
  (`PartnerService.requireApproved`) and answers 403 `partner.not_approved` to any other
  status, including never having applied. Commission and earnings reach a partner only on
  `partners/me` routes (these and §Partner commission), never on a public one.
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
  one-label subdomain of the configured parent domain to the PWA with a DNS-01 wildcard certificate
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
  - `GET /public/storefronts/:slug?language=` returns `{slug, displayName, bio, channels,
    page, logoUrl}` for an `approved` partner; every other status, a reserved name or an
    unknown one is 404. `page` is described under §Storefront page documents.
  - `GET /public/storefronts/:slug/tours` lists the partner's selections that pass
    `listedOfferWhere()`, in `position` order — the same rule that marks a row available
    on the storefront page. One content language at a time, like `/public/tours`. Filters:
    `departureFrom`, `departureTo`, `originCityId`, and `priceMin`/`priceMax` in toman
    against the from-price; a bounded search keeps plain toman prices only. The response
    adds the filter's choices over the whole listing in that language, never the filtered
    page: `origins`, its origin cities, and `priceRange`, the lowest and highest plain
    toman from-price (null when none has one). The storefront splits that range into
    three round price bands at its thirds, and offers none when the span is too narrow.
  - `GET /public/storefronts/:slug/tours/:tourId` returns one listed selection, any
    language, else 404.
  - Tours use the public projection (`toPublicTour`) minus the agency's phone, Instagram
    handle and website. No commission, earnings or owner data is on any storefront route.
- **Pages.** Both are server-fetched so a missing storefront or tour is a real 404. The home
  renders the partner's page document (§Storefront page documents); the shell around it
  keeps the header, the disclosure (agency runs the tour; monno handles booking, payment
  and support; the partner is an independent sales partner) and the footer. A `TourGrid`
  block server-renders the first unfiltered page; filters then read the API from the browser
  through the shared fetcher, so storefronts need an absolute `NEXT_PUBLIC_API_URL` —
  relative to a storefront host, `/api/v1` reaches the PWA, not the API. Its canonical is
  the storefront's own address, with `/en` for English. The tour page is `TourDetail` with `storefrontHref`: no agency contacts
  or request form, one absolute "Book on monno" link to the attribution claim on
  the main site (§Attribution), which lands on the tour's booking step (§Bookings), with a
  line under it saying booking and payment happen on monno. A full tour has no hand-off; its
  one action is the storefront's other tours. The monno tour page is its
  canonical. A tour in the other language is a `404`.
  The shell carries no main-site navigation; footer links are absolute on
  `publicSiteOrigin()`.
- **Dashboard links.** The approved partner shares the storefront address and, per tour on
  their storefront (a selected offer card, or an available row on the storefront page),
  `<storefront>/tours/<id>`. A tour is shareable only once it is on the storefront, because
  only a listed selection has a storefront page; the catalog card's next step is therefore
  adding it, then sharing it. On a touch device with the Web Share API the link opens the
  share sheet; elsewhere it is copied, and the button says which. The PWA builds links from
  `NEXT_PUBLIC_STOREFRONT_PARENT_HOST` with the dashboard's own scheme.
- **Not yet.** Storefronts have no sitemap entries.

## Attribution

Which partner introduced a traveler (E10-5). Code lives in `apps/core-api/src/partner/`
(`partner-attribution.*`).

- **Hand-off token.** Cookies on `{slug}.monno.ir` do not reach the main host, so the
  storefront's monno action carries a signed token instead:
  `base64url(payload).base64url(HMAC-SHA256(secret, payload))` over `{p: partnerId,
  o: offerId, iat}`, keyed by `PARTNER_ATTRIBUTION_SECRET` (32+ characters; core-api
  refuses to start without it in production, and uses a per-process secret elsewhere).
  `GET /public/storefronts/:slug/tours/:tourId` mints it per read as `handoffToken`. It
  lives 24 hours: it covers only the hop to monno, not the attribution window.
- **Claim.** The action links to
  `<publicSiteOrigin()>/api/v1/public/partner-attribution/claim?t=<token>`, so it is served
  on the main host. A token that verifies (constant-time), is under 24 hours old, names an
  `approved` partner and an offer listed to partners (`listedOfferWhere`) creates a
  `PartnerAttributionEntity` (`key` uuid, partner, offer, tour, `claimedAt`, `expiresAt`) and
  sets `vv_partner_attr=<key>` (`HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` in
  production, `Max-Age` of the window). Attribution is never created from an unsigned
  value, a `Referer` or the storefront host.
- **Local development.** Without nginx the main host does not serve `/api/v1`, so
  `next.config.ts` rewrites `/api/v1/public/partner-attribution/*` to `NEXT_PUBLIC_API_URL`
  outside production.
- **Never blocks the traveler.** The answer is always a relative 302 built on the server,
  in the tour's own language: to its booking step (`/tours/<id>/book`, `/en/tours/<id>/book`)
  when the token is ours and its offer is still listed (so the tour is bookable), whether or
  not the token has expired; to the tour page (`/tours/<id>`) when the offer exists but is no
  longer listed, since that page keeps the agency's contacts; otherwise the homepage (the
  tour directory). No cookie on any failure.
  No query parameter can change the target. It is `no-store`, and not rate limited until
  the API trusts the proxy's client address (founder decision 2026-11-29, as for the public
  reads).
- **Booking-page context.** `GET /public/partner-attribution/current?tourId=` (public,
  `no-store`) reads the cookie and returns `{partner: {displayName, slug} | null}`: the
  partner only for the tour the claim was made on, inside the window, while `approved`
  (`PartnerAttributionService.introducerFor`). It never names a partner for another tour,
  even one the claim would credit, and credits nothing. The PWA's booking page reads the
  `HttpOnly` cookie on the server and forwards it, then says "you came from {partner}'s
  page" with a link back to the storefront tour page.
- **Window:** 10 days from the claim (founder decision 2026-11-29).
- **Last hand-off wins.** A newer successful claim replaces the cookie; its row links to the
  claim the incoming cookie named (`previous`), so earlier claims stay as a chain of
  history. An unknown incoming cookie links nothing.
- **Order-time read.** `PartnerAttributionService.resolveForOrder({attributionId, tourId,
  at})`, exported by the partner module, returns `{attributionId, partnerId, offerId,
  commissionBasisPoints}` or `null`. It covers any order for a tour with an `open` partner
  offer, placed before `expiresAt`, at that ordered tour's own current rate — not only the
  tour handed off on. `null` for an unknown id, an expired window, a partner no longer
  `approved`, or an ordered tour without an open offer. Checkout reads the cookie with
  `readPartnerAttributionCookie(request)` and snapshots the result onto the order
  (§Bookings); nothing recomputes it later.
- **Not built.** Partner-facing click or claim statistics, attribution on traveler
  requests, and program terms text.

## Bookings

A traveler's booking of one tour (E10-7), its payment (E10-8), and the manual agency
payout (E10-10). Code lives in
`apps/core-api/src/tour-order/`, the PWA's `tours/[id]/book`, `orders`,
`dashboard/bookings`, `dashboard/refunds` and `dashboard/payouts`, and the my-tours "Capacity" field.
The path decision and the order lifecycle are drawn in
[`instant-checkout-flow.fa.html`](instant-checkout-flow.fa.html), in Persian; open it in a
browser.

- **Bookable** means the tour passes `publicVisibilityWhere()` and has an `open` partner
  offer. The public tour API carries `bookable`, list cards show "Bookable on monno" and
  the tour page leads with "Book on monno". Any other tour keeps only the information
  request and agency contacts. A non-bookable tour is refused as
  `tour_order.not_bookable`, whatever the reason.
- **Departure.** Preview and create require `departureId`, an upcoming active departure; an
  undated tour sends its undated row. A missing one is `tour_order.departure_required`, any
  other is `tour_order.departure_invalid`.
- **Sold out is refused on both paths.** A tour or date that is sold out
  (`tour-variants-and-pricing.md` §11) is `tour_order.sold_out`, a sold-out hotel option is
  `tour_order.variant_sold_out`. The traveler can still send an information request. The
  agency may still confirm a booking request that arrived before it marked the date full.
- **Capacity** is an optional seat count per departure, shared by every hotel option and set
  only by the agency (`PUT tours/me/:id/seats {departureId, capacity}`, `TOUR_WRITE`; null
  clears it). Null is no count and zero is sold out. Remaining seats are the count less the
  sum of `heldSeats` across that departure's orders, floored at zero. A change never touches
  existing holds. Every write that can raise held seats, and every change to a count or a
  sold-out flag, first takes the tour row's write lock, and booking reads both again under
  it, so a check and the hold it grants are one decision. Each my-tours departure carries
  `markedSoldOut`, `soldOut`, `capacity`, `held` and `remaining`.
- **Path**, decided on the server and stored as `path`. `immediate` needs instant checkout
  on for the tour, an announced date, a final price for the party, and any entered capacity
  to seat it. An undated tour therefore always waits for the agency's quote.
  Instant checkout is `PartnerOfferEntity.instantCheckout` when set (true or false), else
  the agency's `AgencyEntity.instantCheckout` (`instantCheckoutOn` in
  `partner-offer.instant.ts`, founder decision 2026-12-11: agency default plus a per-tour
  override). The override is on the offer because a tour is bookable only while open to
  partners; it survives closing and reopening. The agency default is set on
  `/dashboard/bookings` (`PUT /agencies/me/booking-settings`), the override in the tour's
  «نحوهٔ ثبت رزرو» panel (`PUT tours/me/:id/partner-offer/instant-checkout`
  `{instantCheckout: boolean | null}`); both need `PARTNER_OFFER_WRITE`, owner-only, since
  paying at once commits the agency to confirming or refunding.
- **Readiness.** `instantCheckoutReadiness` applies the same rule without a party size:
  per choice (each active option, or without options each date still on sale) it finds a
  final price or the first blocker (`date`, `basis`, `price`, `rate`, `sold_out`). The offer state carries
  it as `instantCheckout {on, agencyDefault, choices, payable, blockers}` so the tour page
  says why bookings still wait for a quote and where to fix it; partner catalog and
  selection items carry it as a read-only `bookingPath` (`pay_now`, `mixed`, `quote`).
  A final price is a per-person price on the chosen option (or, without options, the price
  the chosen departure states, else a single-priced tour's) that converts whole to toman;
  with options a departure price is display-only. Per-person
  is the effective basis (`tour-variants-and-pricing.md` §10). A foreign or
  mixed-currency price converts at current rates; without one the path is `quote`, as it
  is for anything else. An unknown seat count does not block `immediate` (founder,
  2026-12-05): a crawled tour almost never has one entered, and the agency still confirms
  or declines after payment. Every order snapshots the listed price
  and the rates its amount used (`listedPrice*`, `exchangeRates`). A tour with options
  requires `variantId`. When entered capacity cannot seat the party, both paths are
  refused (`tour_order.sold_out` or `tour_order.insufficient_seats`).
  - `immediate` starts `awaiting_payment`. It holds `travelerCount` seats and snapshots
    `amountMinor` (unit price × travelers) in `IRT`. `paymentDeadline` is the checkout
    deadline, `CHECKOUT_HOLD_MINUTES` = 30 (an engineering default, not a founder figure).
  - `quote` starts `requested` and holds nothing. The agency confirms with `amountMinor` and
    `paymentDeadlineHours` 2–72 (default 24). If the departure has an entered capacity, the
    confirm holds the seats until that deadline, under the same tour lock, so a quote and a
    checkout cannot both take the last seat. The agency can also decline with
    `no_seats`, `price_changed` or `other` and an optional note shown to the traveler.
- **States:** `requested`, `awaiting_payment`, `confirmed`, `declined`, `canceled`,
  `expired`, `paid`, `refund_pending`, `refunded`. The traveler may cancel `requested`,
  `awaiting_payment` or `confirmed` while unpaid; a repeat answers with the canceled order.
  A job every minute expires unpaid `awaiting_payment` and `confirmed` orders at their
  deadline. Cancel and expiry set `heldSeats` to 0 under the order's row lock and only from
  a live status, so seats are released exactly once. `TourOrderTransitionEntity` is the
  append-only history (`paid`, `final_confirmed`, `refund_requested` and `refunded` join the
  033 kinds).
- **Payment.** An order that becomes payable (the immediate checkout hold, or the agency's
  quote confirm) creates its one `Payable` in the same transaction: purpose `tour_order`,
  the order's amount and currency, the traveler as payer, `expiresAt = paymentDeadline`,
  `returnPath = /orders/<reference>`. Cancel and expiry call `cancelPayable` *before*
  ending the order. A settled payable refuses, so cancel answers `tour_order.already_paid`
  and expiry skips the order; the payment wins. Only the `tour_order` settlement handler
  sets `paid` (`paidAt`, `settlementId`), idempotent on `settlementId`. An order already
  ended throws, so its effect lands in the payment core's review queue. The handler
  cannot notify. The per-minute tick sends the paid notifications for rows whose
  `paidNotifiedAt` is null, claiming each under its lock. Checkout offers the methods
  in `TOUR_ORDER_PAYMENT_METHODS` that a registered provider serves (only `mock` until 035,
  so production shows payment unavailable). The order API carries `payablePublicId`,
  `payableStatus`, `paidAt`, `paymentMethods` and the final-decision and refund fields.
- **Final decision.** A paid quote is final at once (`finalConfirmedAt = paidAt`). A paid
  immediate order keeps its seats and sets `finalDecisionDeadline`, `FINAL_DECISION_HOURS`
  = 24 after payment. That figure is an engineering default; the booking terms set the
  live window before launch. The agency `finalize`s at the paid price or `final-decline`s
  with 033's reasons. The tick times out a missed deadline. All three lock the order and
  act only on `paid` without `finalConfirmedAt` before the deadline, so the first wins and a
  late confirmation is `tour_order.not_awaiting_final`.
- **Manual refund (v1, founder decision 2026-11-30).** Decline or timeout after payment
  sets `refund_pending`, returns the seats, and records `refundAmountMinor` (always the paid
  amount), `refundReason` (`agency_declined` or `agency_timeout`) and `refundRequestedAt`.
  It notifies the traveler and the platform admins. Admins work
  `GET tour-orders/admin/refunds` and the page `/dashboard/refunds`. They call the traveler
  at `contactPhone` for the destination account (no bank details are stored), transfer the
  money outside monno, and `POST tour-orders/admin/:reference/refund {transferReference}`.
  That sets `refunded` and tells the traveler. A repeat with the same reference is a no-op;
  another reference is `tour_order.already_refunded`. The agency sees the refund but not
  the admin who recorded it.
- **Manual agency payout (v1, founder decision 2026-11-30).** An order enters Due once
  its status is `paid` and `finalConfirmedAt` is set. The admin queue at
  `/dashboard/payouts` reads `GET tour-orders/admin/payouts?status=due|paid_out`.
  Due shows the oldest confirmation first and includes the paid amount and partner
  commission snapshot. After making the transfer to the destination agreed
  outside monno, the admin records one payout per order with
  `POST tour-orders/admin/:reference/payout {amountMinor, transferReference}`. The actual
  transferred amount is a positive whole-toman amount capped at the traveler's payment.
  The order lock protects the payout record and the `paid_out` history entry. An identical
  retry returns the saved record. A different amount or reference returns
  `tour_order.already_paid_out`. The booking remains `paid` and the agency sees the
  payout amount, recorded time and bank reference. Accepted agency members receive an
  in-app notification after the write commits. The admin queue includes the recording
  admin. The payout amount does not compute a sales fee, reserve or net proceeds.
- **Snapshots** taken once at creation and never recomputed: price (`amountMinor`,
  `currencyCode`) when set, `cancellationPolicy` from the offer plus `policyAcceptedAt`
  (the form requires `acceptPolicy: true`), `contactPhone` from the account (an account
  without a phone gets `tour_order.phone_required`), the booked `departureDate`/`returnDate`
  (copied from the chosen departure, or from a tour without departure rows; every order
  view reads these, so a re-crawl that moves or removes a date changes no order), and
  attribution. Attribution comes from
  `resolveForOrder` with the request's `vv_partner_attr` cookie. It stores `partner`,
  `partnerAttribution` (the winning claim, whose `previous` chain is its history) and
  `commissionBasisPoints`. With the ordered tour and `created_at`, these explain the
  commission. A later rate change does not touch the order.
- **Identity.** `reference` is `VV-` plus six characters from an alphabet without 0/O or
  1/I/L. `requestKey` is idempotent per traveler: a replay with the same choice returns the
  order, and other content answers `tour_order.key_conflict`. References render monospaced
  and LTR, because Persian fonts draw 7 like V.
- **Routes.** Traveler (JWT, any account): `GET tour-orders/preview`, `POST tour-orders`,
  `GET tour-orders/me`, `GET tour-orders/me/:reference`,
  `POST tour-orders/me/:reference/cancel`. Agency (`tour-orders/agency`, scoped):
  list and detail need `AGENCY_READ`. The list takes a `view` instead of a status, so a
  booking is grouped by what the agency has to do with it: `action` (`requested`, or `paid`
  without `finalConfirmedAt`; nearest decision deadline first, then the oldest request),
  `awaiting_payment` (`awaiting_payment` or `confirmed`; nearest payment deadline first),
  `upcoming` (final, departing today or later or with no date; nearest departure first) and
  `closed` (declined, canceled, expired, refunds, and final bookings that departed; newest
  first). Every order is in exactly one view. Optional `tourId` and `departureId` narrow it
  and its per-view `counts`; `scope` echoes the named tour and date when they belong to the
  agency. Rows carry `travelerName` and `departureId`. `confirm` and `decline` need
  `BOOKING_WRITE` (owner and member), are not suspension-safe, and work from `requested`
  only; `finalize` and `final-decline` need the same and work only on a paid immediate
  order awaiting its final decision. Admin (`tour-orders/admin`, platform `admin`): the
  refund queue and record routes above. Another traveler's or agency's reference reads as
  404.
- **Agency surfaces.** `/dashboard/bookings` shows the four views as tabs with counts,
  opening on `action`. The view, `tour` and `departure` live in the URL. Opened for a
  tour without a view, it shows the first non-empty view. A booking's back link returns to
  the dashboard path it was opened from (`?from=`, dashboard paths only). The same list
  read feeds the dashboard card, the "Bookings for this tour" panel on
  `/dashboard/my-tours/:id`, the per-date "View bookings for this date" link beside held
  seats, and the nav badge ([e4-agency-shell](e4-agency-shell.md)). The booking detail links
  its tour title to the tour page.
- **Disclosure.** Before submit and on every order page, the traveler sees the operating
  agency, monno's role (booking, payment and support on the agency's behalf, including
  refunds), the support phone and email from `brand.contact` (with the reference once an
  order exists) and the `standard_package_v1` table.
- **Booking page.** `/tours/:id/book` is open to guests and shows one step at a time under
  a step indicator: "Your trip" (date, hotel option, travelers, note; "Continue" checks
  them), then for a guest only an embedded sign-in (`LoginPanel` with intent `booking`,
  which never navigates; the session appearing moves on to review), then "Review and book".
  A finished trip step can be reopened from the indicator or "Change trip"; sign-in cannot.
  A sticky summary beside the steps (above them on phones) shows the tour, agency, choices
  and money: the previewed total, the agency-quote notice, or before a preview the listed
  per-person price. The preview and submit stay signed-in only, so a guest sees the total
  after signing in. The review lists what happens next for the server's path, the
  disclosure and the policy table, directly above one action, "Accept the policy and book",
  whose press is the acceptance (`acceptPolicy: true`); there is no separate checkbox.
  Choices and the current step are kept in session storage per tour, so a reload or the
  Google round trip (`returnTo` is this page) returns to them; they are cleared once an
  order is created.
- **Checkout and receipt.** The order page shows checkout while the payable is open and
  unexpired: amount, agency, monno's role, the final-confirmation window and full-refund
  promise on the immediate path, the policy, and a purchase-terms checkbox linking to
  `/terms` before Pay. Pay sends only `{method, idempotencyKey}`, one key per mounted
  checkout. Deadlines render in the viewer's time zone. Once paid it shows the receipt:
  reference, amount, paid time, agency, role, and the support route for change,
  cancellation or refund. It reads "Paid, awaiting agency confirmation", "Booking
  confirmed", "Refund pending" or "Refunded" with the transfer reference.
- **Partner commission.** What an attributed order earns is derived on read; see
  §Partner commission.
- **Not yet.** A real gateway (035), agency payouts (039), partner commission
  `paid`/`adjusted` states and partner payouts (E10-9), cancellation penalties and refunds
  after final confirmation (E10-11), a payment-core `Refund` record, moving a booking to
  another departure and passenger identity details.

The public traveler terms at `/terms` describe agency and Monno responsibilities,
checkout with the gateway active, and cancellation and refund support. The terms
reuse the booking cancellation table. Launch gates are tracked in `product/mvp.md`.

## Partner commission

What a partner earns on an attributed order (E10-9; decision 7, Commission base, in
`discovery/partner-tour-sales.md`). `partnerCommission(order, today)` in
`apps/core-api/src/tour-order/tour-order.commission.ts` is the one rule.

- **Derived, never stored.** It reads the order's own snapshots: `partner`,
  `commissionBasisPoints`, `status`, `amountMinor`, `refundAmountMinor`,
  `departureDate`/`returnDate` and `finalConfirmedAt`. A stored figure would need a second
  write on every refund and could drift from the order. An order without `partner` has no
  commission (`null`).
- **Base.** What the traveler pays for the tour: `amountMinor` less `refundAmountMinor`,
  floored once per order with `partnerEarnings` (never per traveler and summed). The
  listed price and the offer's current rate are never used. The catalog's per-traveler
  range (§Partner selection) is an estimate only, and a quote can fall outside it.

| Order status | State | Amount |
|---|---|---|
| `requested` | `awaiting_price` | null |
| `confirmed`, `awaiting_payment` | `unpaid` | expected, on `amountMinor` |
| `paid`, tour not run (including awaiting the agency's final decision) | `pending` | on the base |
| `paid`, `finalConfirmedAt` set and the tour has run | `payable` | on the base |
| `canceled`, `expired`, `declined`, `refund_pending`, `refunded` | `none` | 0 |

- **Has run** means `returnDate`, else `departureDate`, is before `startOfToday()`, the
  boundary that makes a departure bookable "today or later". An order with neither date
  stays `pending`. A traveler cancellation earns nothing even if a penalty is kept (E10-11
  must keep this rule).
- **Routes.** `GET /partners/me/orders` (approved partners, else 403
  `partner.not_approved`) lists the caller's attributed orders newest first, paged with
  `limit`/`offset`: `reference`, tour `{id, title}`, `createdAt`, `departureDate`,
  `travelerCount`, `status`, `commissionBasisPoints` and `commission: {state, amountMinor,
  currencyCode}`, plus `totals.pending` and `totals.payable` over all of the partner's
  orders. Nothing identifies the traveler. The agency booking detail and the admin payout
  queue carry the same `commission` object beside `commissionBasisPoints`.
- **Not yet.** `paid` and `adjusted` states, recording partner payouts and partner bank
  details (a later E10-9 brief).

## Storefront page documents

A storefront home (E10-6) is a Puck `Data` document, `{root: {props}, content, zones}`,
stored per partner in `StorefrontPageEntity` (`partner` unique, `publishedData`,
`publishedAt`, `publishedBy`, `version` counting publishes, `draftData`,
`draftUpdatedAt`). A row may hold only a draft: until the first publish, visitors keep
seeing the default template in their own locale.

- **Closed block set.** `Hero` (`title` ≤80, `subtitle` ≤200, optional `imageAssetKey`
  cover photo), `PartnerProfile` (no
  fields; renders the partner record), `TourGrid` (`heading` ≤80, `maxItems` 1–24,
  `showFilters`), `RichText` (`doc`) and `Faq` (`items` 1–12 of `question` ≤200 /
  `answer` ≤1000, plain text). At most 20 blocks, and exactly one `TourGrid`: a storefront
  always lists tours, and the editor offers no way to add, duplicate or delete the grid. Root props are `theme`, an optional
  `logoAssetKey` and an optional `brandColor` (`#rrggbb`, stored upper-case, required by
  the `custom` theme and remembered under a preset). Partners get no text colors, fonts,
  CSS, HTML or embeds: a closed set keeps every storefront legible and safe.
- **The API is the authority.** `validateStorefrontPage()`
  (`apps/core-api/src/storefront/storefront-page.validator.ts`) runs on every write and
  rejects an unknown block, an unknown prop, a wrong type, an over-limit length or count,
  and any `zones` entry (v1 has no slots), answering 400 `storefront.page.invalid` with the
  failing path. A `logoAssetKey` or Hero `imageAssetKey` must be one of this partner's
  uploads of that kind. The PWA's
  `storefront.page.manifest.json` names the blocks, props and themes; the validator spec
  reads it and fails when the two disagree, since the PWA has no test runner.
- **Rich text is Tiptap JSON, never HTML.** Only paragraph, heading (levels 2–3), bold,
  italic, bullet and ordered lists, list items, and `https:` links, with at most 5,000
  text characters. A string value is rejected. The storefront renders the JSON as React
  elements with no HTML parsing. This matters because the Puck editor's first render
  injects stored HTML raw, so the server must be the gate.
- **Live tour facts.** Page data never holds prices, capacity or tour facts. `TourGrid`
  reads the 028 listing when the page renders.
- **Templates** are API data in `storefront-page.templates.ts`: `featured` (Hero,
  TourGrid, Faq) and `personal` (PartnerProfile, RichText, TourGrid), with placeholder
  copy in `fa` and `en` that passes the validator. Applying one replaces `content` and
  keeps the theme, logo and the first Hero's cover photo (dropped by a template without
  a Hero). The dashboard previews each template in the partner's own theme, logo and
  photo. Its copy uses the request's `language` (the dashboard's
  locale). A partner with no published page is served `featured` in the visitor's locale,
  filled with the partner's name.
- **Themes** are fourteen presets plus `custom`, all CSS-variable sets; `custom` is
  derived in the PWA from `brandColor`, correcting every text color, so every text
  pairing passes 4.5:1 whatever the color (`apps/pwa/DESIGN_LANGUAGE.md` §Storefront
  theme presets). The shell applies the theme and shows the logo in the header, falling
  back to the name.
- **Owner API** (`/partners/me/storefront-page`, approved partners, else 403
  `partner.not_approved`): `GET` (published page, `draftData`, `draftUpdatedAt`, both
  logo URLs, and `imageUrls` keyed by photo key), `PUT draft {data}`, `POST publish` (re-validates the draft, copies it to
  `publishedData`, increments `version`, clears the draft; 400 `storefront.draft.missing`
  without one), `DELETE draft`, `PUT template {templateId}`, `PATCH theme {theme,
  logoAssetKey?, brandColor?}` (replaces the root props: an absent key removes the logo
  or brand color), `POST logo` (multipart `file`), and
  `POST`/`DELETE hero-image?blockId=` (multipart `file`; 400
  `storefront.hero_image.no_block` when that Hero is not on the page).
  Template, theme, logo and photo writes edit the draft while one exists, and publish otherwise,
  so they never publish part of unpublished editor work.
- **Logos** are PNG, JPEG or WebP, checked by magic bytes, up to 1 MB. Like tour images
  they are public-read objects under `storefront-logos/partner-<id>/`. After every write
  the service deletes any previous logo that neither the published page nor the draft
  still uses. There is no private storage path, so a logo is public as soon as it is
  uploaded. Hero cover photos follow the same rules under
  `storefront-images/partner-<id>/`, up to 3 MB; the public storefront payload carries
  their URLs as `imageUrls`. The text over a photo is white on a 55% black scrim, which
  keeps 4.5:1 on any image (`apps/pwa/DESIGN_LANGUAGE.md` §Storefront theme presets).
- **Editor** (`/dashboard/partner/storefront/edit`, brief 031). Puck in the browser only,
  at 1024px and wider; narrower screens get a "use a larger screen" state. It loads
  `draftData ?? publishedData ?? default template`, autosaves the draft 2 s after the last
  change, shows saved, saving and failed states, and on a 400 names and selects the block
  the error path points at while keeping local state. Publish saves pending work first.
  Previews use the storefront's own block markup (`storefront.component.blocks.tsx`); the
  tour grid previews the public listing through SWR. Puck's built-in Publish control is a
  non-focusable `span`, so the header renders its own button. All Puck UI text comes from
  `partner.editor.puck.*` through the `dictionary` prop; dnd-kit's screen-reader drag
  announcements are outside that dictionary and stay English.
- **Editor security conditions.** The canvas is a same-origin, unsandboxed iframe, so it
  only ever starts from validator-accepted data, and staff review storefronts through the
  rendered public page, never the editor. The editor imports `@puckeditor/core/no-external.css`,
  never `puck.css`, and makes no third-party request. Puck's rich-text field emits HTML;
  the editor converts it with Tiptap `generateJSON` and exactly the allowed extension set
  (link marks keep only `href`) before saving. The canvas overrides Puck's default
  rich-text transform, which writes HTML with `dangerouslySetInnerHTML`, and draws the
  converted JSON as React text instead.
- **Rendering.** The storefront renders with `Render` from `@puckeditor/core/rsc` and
  imports no Puck stylesheet, so it requests nothing from a third-party host. The page's
  `h1` is the first Hero or PartnerProfile block; with neither, a visually hidden `h1`
  holds the name.
- **Dependency pin.** `@puckeditor/core` is pinned to exactly `0.24.2`. Its dependency
  `@puckeditor/cli` resolves to `latest`, which has only canary releases, so the root
  `pnpm.overrides` pins the reviewed `0.25.0-canary.8b6e0f33`. The runtime never imports
  the CLI. The editor's `@tiptap/*` packages are direct PWA dependencies, pinned to the
  `3.35.1` Puck already installs, so the conversion and Puck's editor share one schema
  implementation.
