# Task — Let agencies open a tour to sales partners with a commission

Filename: `025-agency-partner-offers.md`.

**Written:** 2026-11-27 · **Product backlog:** E10-2 (`docs/product/mvp.md` §E10)
**Depends on:** nothing
**Lands in:** this repository — see `AGENTS.md` §Boilerplate and derived projects
**Source:** founder decisions 2026-11-27, `docs/discovery/partner-tour-sales.md`
§Agency offers and partner storefronts (first bullet), §Money flow and §Traveler cancels a
predefined package

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns whether it
is queued or in the backlog. A `ready`/`decision-complete` brief has no unresolved choice;
unresolved choices make it `blocked`.

## 0. Working set

**Read:** the discovery sections named in Source; `docs/engine/e4-agency-shell.md` §2.7
(own tours) and §2.10 (suspension); the precedents below.
**Do not read:** crawler and extraction internals, Instagram, lead code, partner storefront
work, `docs/archive/`.

**Files and precedents.**

```text
apps/core-api/src/tour/tour.me.controller.ts      @AgencyScoped own-tour routes — route and guard precedent
apps/core-api/src/tour/tour.visibility.ts         publicVisibilityWhere() + listing blocker predicate (reuse, don't fork)
apps/core-api/src/tour/tour-variant.entity.ts     variant prices and capacityStatus/capacityConfirmedAt
apps/core-api/src/agency/agency.permissions.ts    AgencyPermission + AGENCY_ROLE_PERMISSIONS + suspension allow-list
apps/pwa/src/app/[locale]/dashboard/my-tours/     own-tour card + form modal precedent
```

**Task-specific invariants.**

- **Commission storage.** Commission is an integer `commissionBasisPoints` from 1 to
  10000, never a float.
- **Earnings preview.** Partner earnings previews are computed on the server as
  `floor(amount × bp / 10000)` in the tour's currency units. IRT has exponent 0.
- **Currency.** Only tours priced in `IRT` with a known `priceAmount` can be opened.
  Foreign-currency conversion terms (§Money flow) are not built.
- **One offer per tour.** A tour has at most one offer row. Closing and reopening reuse it.
- **Listing eligibility.** An offer can be listed to partners only when it is `open`, its
  tour passes `publicVisibilityWhere()` and its agency is active. Do not write a second
  visibility rule.
- **Cancellation policy.** v1 has one cancellation policy, `standard_package_v1`: the
  Article 12 table in the discovery doc's §Traveler cancels a predefined package. Its
  traveler-facing text lives in messages under `partnerOffer.policy.standard_package_v1`.
  Opening an offer records the agency's acceptance of it.

## 1. Outcome

An agency owner can open one of the agency's listed tours to sales partners at a commission
they set, and later change the rate or close the offer. Before opening, they see the
standard cancellation policy partners will sell under and what a partner would earn per
traveler at the tour's price range. Other staff see the offer state read-only.

## 2. Evidence and reason

Observed: tours already carry the facts an offer needs. `TourEntity` holds the price range,
services (inclusions), departure and return dates, and the price currency.
`TourVariantEntity` holds per-option price and agency-owned capacity. No commercial terms
exist anywhere. Brief 026 needs open offers to show to partners.

## 3. Decided behavior

1. **Entity.** `PartnerOfferEntity` has:
   - `tour` (unique) and `agency`;
   - `status`: `open` or `closed`;
   - `commissionBasisPoints` and `rateChangedAt`;
   - `cancellationPolicy` (enum, `standard_package_v1`) and `policyAcceptedAt`/`By`;
   - `openedAt`/`By` and `closedAt`/`By`.
2. **Permission.** Add `AgencyPermission.PARTNER_OFFER_WRITE` and grant it to
   `AGENCY_OWNER` only, because opening an offer commits the agency to commercial terms.
   It is not suspension-safe; the existing allow-list already refuses it while suspended.
3. **API** under the own-tour controller family. The agency comes from membership, and a
   tour of another agency answers 404.
   - `GET tours/me/:tourId/partner-offer` returns the offer, or `null`, plus an eligibility
     verdict.
   - `PUT tours/me/:tourId/partner-offer` with `{commissionBasisPoints, acceptPolicy}`
     opens or updates the offer. `acceptPolicy: true` is required whenever the offer
     changes from closed or missing to open. A rate change while open updates
     `rateChangedAt`.
   - `POST tours/me/:tourId/partner-offer/close` closes the offer.
   - Refusal codes: `partner_offer.tour_not_listed` (fails the visibility predicate),
     `partner_offer.price_unknown` and `partner_offer.currency_unsupported`.
4. **My-tours list.** Each item gains `partnerOffer: {status, commissionBasisPoints} | null`
   for display.
5. **PWA.** The my-tours card gets a "Partner sales" control.
   - The open/edit modal has:
     - a percentage input (up to 2 decimals, converted to basis points);
     - the standard policy text;
     - a per-traveler earnings preview for the price range, formatted with next-intl;
     - an acceptance checkbox when opening.
   - States:
     - `open`: badge showing the rate;
     - `closed`: plain;
     - open but no longer listed: "not visible to partners" plus the existing listing
       blocker reason.
   - Members without the permission see the state with no controls.
6. **Ineligibility.** A tour that becomes ineligible after opening (departed, removed or
   price lost) keeps its open row. It is hidden from partners by the listing rule, not
   closed automatically.

## 4. Scope

**In:** the offer entity, permission, API and DTOs; the my-tours list field; the PWA control
and modal; the `partnerOffer` messages.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Veravoy sales fee display and the agency terms document | Founder-owned payments and terms work. |
| Per-variant commission, foreign-currency offers, custom cancellation policies | No decision; v1 is one rate per tour, IRT, standard policy. |
| Exclusive or invited partners | Not in the requirements. |
| Public "can be bought" marking (§Booking and payment requirements item 5) | Needs checkout. |
| Notifying partners of offer changes | Not requested. |

## 5. Decisions and blockers

None — this brief is decision-complete.

## 6. Verification bar

- **Opening:** an owner opens an IRT tour at 8.5%, which is stored as `850`. Reading it
  back shows `open` with the policy acceptance recorded.
- **Refusals:**
  - An agency member gets 403.
  - A suspended agency's owner is refused.
  - Another agency's tour gets 404.
  - A USD-priced tour gets `currency_unsupported`.
  - A departed tour gets `tour_not_listed`.
  - Opening without `acceptPolicy` is refused.
- **Earnings preview:** at 8.5% on 24,500,000 IRT the preview is 2,082,500. The rendered
  value uses next-intl formatting in both locales.
- **Lifecycle:**
  - A rate change updates `rateChangedAt`.
  - After close, reopening needs `acceptPolicy` again.
- **Rendering:** the my-tours card renders the open, closed and open-but-not-listed states
  in `fa` and `en` at 375px and 1280px.
- **Regression:** existing tour edit, image and capacity flows are unchanged.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | `docs/engine/partner-sales.md` §Agency offers (create the file if 024 has not). Add the new capability to the role/permission description in `docs/engine/e4-agency-shell.md` §2.8 if that section lists capabilities. |
| Milestone status, blocker, or next step | None. |
| Product scope, priority, or gate | None. |
