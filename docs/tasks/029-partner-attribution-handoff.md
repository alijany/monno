# Task — Hand storefront visitors to Veravoy with signed partner attribution

Filename: `029-partner-attribution-handoff.md`.

**Written:** 2026-11-27 · **Product backlog:** E10-5 (`docs/product/mvp.md` §E10)
**Depends on:** 028 (storefronts) landed
**Lands in:** this repository — see `AGENTS.md` §Boilerplate and derived projects
**Source:** founder decisions 2026-11-27, `docs/discovery/partner-tour-sales.md`
§Decisions of record item 3 and §Agency offers and partner storefronts (attribution
bullet). Brief-time decision: deliver the hand-off and a server-side read that the
founder's checkout consumes, and leave traveler requests unchanged.

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns whether it
is queued or in the backlog. A `ready`/`decision-complete` brief has no unresolved choice;
unresolved choices make it `blocked`.

## 0. Working set

**Read:** `docs/engine/partner-sales.md` (§Partners, §Agency offers, §Storefront hosting and
pages); the precedents below.
**Do not read:** traveler-request or lead code (deliberately unchanged), payments and billing
docs, crawler, Instagram internals except the cited HMAC check, `docs/archive/`.

**Files and precedents.**

```text
apps/core-api/src/instagram/instagram.controller.ts   HMAC-SHA256 + length-guarded timingSafeEqual precedent (~L150-170)
apps/core-api/src/instagram/instagram.controller.ts   OAuth callback: public GET that ends in a server-built redirect
apps/core-api/src/partner/, partner-selection/       partners and selections (024-026)
apps/core-api/src/storefront/                         storefront public API (028)
apps/pwa/src/app/[locale]/s/[slug]/tours/[id]/page.tsx   storefront tour page whose action changes here
apps/pwa/src/config/site.config.ts                   publicSiteOrigin()
```

**Task-specific invariants.**

- **What attribution is.** It is a first-party record on the main Veravoy host, created
  only from a valid signed token. It is never created from an unsigned query value, a
  `Referer` or the storefront host.
- **Redirect target.** The claim redirect is built on the server from the verified tour.
  The request can never choose the destination.
- **Never block the traveler.** A traveler is never shown an error page. An invalid,
  expired or ineligible token still sends them to the tour, or to `/tours`, without
  recording attribution.
- **No new scope.** This brief creates no order, booking, earnings or payout record.

## 1. Outcome

When a traveler presses "View and book on Veravoy" on a partner's storefront, they land on
the Veravoy tour page with that partner recorded as the introducer for the attribution
window. Veravoy's checkout, which the founder is building, calls one server-side function
when it creates an order. The function answers which partner, if any, should be credited
and at what commission rate.

## 2. Evidence and reason

Observed after 028: the storefront action is a plain link, so Veravoy cannot tell which
partner introduced a traveler. Cookies set on `{slug}.veravoy.com` are not a reliable
hand-off to the main host, and login does not cross hosts. A signed token passed in the
link is the hand-off, and the decision record calls for exactly that.

## 3. Decided behavior

1. **Secret.** Add `PARTNER_ATTRIBUTION_SECRET` (core-api, 32+ random bytes) to
   `.env.example`. Startup fails in production when it is missing.
2. **Token.**
   - Format: `base64url(payload).base64url(HMAC-SHA256(secret, payload))`.
   - Payload: `{p: partnerId, o: offerId, iat}`.
   - Lifetime: 24 hours. It only covers the hop from storefront to Veravoy; the attribution
     window is a separate setting.
   - The storefront tour detail response (028) gains `handoffToken`.
3. **Storefront action.** The action links to
   `<publicSiteOrigin()>/api/v1/public/partner-attribution/claim?t=<token>`.
4. **Claim endpoint.** `GET /public/partner-attribution/claim` is `@Public` and throttled.
   - It verifies the signature with a constant-time comparison, and checks the age, that
     the partner is `approved`, and that the offer is `open` with its tour listable.
   - On success it creates a `PartnerAttributionEntity`: opaque `id` (uuid), `partner`,
     `offer`, `tour`, `claimedAt`, `expiresAt = claimedAt + window`.
   - It sets the cookie `vv_partner_attr=<id>`: `HttpOnly`, `SameSite=Lax`, `Path=/`,
     `Secure` in production, `Max-Age` equal to the window.
   - It answers 302 to the tour's canonical path on the main site, built from tour id and
     content language as in `tourCanonicalUrl()`.
   - A failed check answers 302 to the tour path when the verified payload names a
     resolvable tour, otherwise `/tours`, and sets no cookie.
   - A newer successful claim replaces the cookie. Older rows stay as history.
5. **Order-time read.** `PartnerAttributionService.resolveForOrder({attributionId, tourId,
   at})` is exported from the partner module.
   - It returns `{attributionId, partnerId, offerId, commissionBasisPoints}` or `null`.
   - It returns `null` when the id is unknown, the attribution has expired at `at`, the
     partner is no longer `approved`, or the decided coverage rule (§5) excludes `tourId`.
   - The commission is the rate of the ordered tour's own open offer at `at`. The caller
     snapshots the result onto its order.
   - No controller calls it in this brief; unit tests cover it.
6. **Cookie reader.** Export a small helper that reads `vv_partner_attr` from a request,
   so checkout does not reparse cookies itself.

## 4. Scope

**In:** the secret, token issue and verify, the claim endpoint, the attribution entity and
service, the storefront action URL, unit tests for the verifier and `resolveForOrder`.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Orders, checkout, partner earnings states | Founder-owned checkout work, which consumes `resolveForOrder`. |
| Attribution on traveler requests | Brief-time decision: unchanged. |
| Partner-facing click or claim statistics | Not requested. |
| Program terms text explaining attribution | Legal content, founder-owned. |

## 5. Decisions and blockers

Blocked until these are answered and recorded here:

1. **Attribution window.** Recommendation: **30 days** from the claim. This is in line with
   the creator programs referenced in the discovery doc.
2. **Which orders a claim covers.** Recommendation: **any order for a tour that has an
   open partner offer**, made in the window, at that tour's own rate. This matches the
   Viator and GetYourGuide models and keeps credit when a traveler picks a sibling
   departure. The alternative is "only the tour that was handed off": simpler to explain,
   but it loses credit on a date change.
3. **Several partners.** Recommendation: **the last successful hand-off wins**, which is
   what the cookie replacement in §3.4 implements. Earlier claims stay as history only.

## 6. Verification bar

- **Valid claim:** a storefront action URL with a valid token answers 302 to the Veravoy
  tour path and sets `vv_partner_attr`. One attribution row exists with the right partner,
  offer and expiry.
- **Bad tokens:**
  - A tampered signature, a token older than 24h, a suspended partner and a closed offer
    each answer 302 to the tour (or `/tours`) with no cookie and no row.
  - A `t` value that is not a token answers 302 to `/tours`.
- **Redirect target:** no query parameter can change the redirect target. Try an injected
  `redirect=https://evil.example`.
- **Last hand-off:** a second claim from another partner replaces the cookie, and
  `resolveForOrder` returns the second partner.
- **`resolveForOrder` unit tests:** cover expiry boundary, partner suspension, a closed
  offer on the ordered tour, and the decided coverage rule.
- **Startup check:** with `NODE_ENV=production`, core-api refuses to start without the
  secret.
- **Regression:** the traveler request form on `localhost:8000/tours/<id>` still submits
  unchanged.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | `docs/engine/partner-sales.md` §Attribution (token, window, coverage, last hand-off, `resolveForOrder` contract). Answer the "multiple partners" question in `docs/discovery/partner-tour-sales.md` §Agency offers and partner storefronts by linking to that section. |
| Milestone status, blocker, or next step | None. |
| Product scope, priority, or gate | None. |
