# E7 Public Site — Architecture & Decisions of Record

Scope: backlog items E7-1 (public landing + B2C tour listing), E7-2 (agency section →
panel login), E7-5 (privacy / data-deletion / terms). Companion to `docs/product/mvp.md`
§3 (E7 backlog) and `docs/README.md` (phase-0a ordering). Status lives in
`docs/e2-state.md` — E7 is thread 1 of the minimum reviewable product.

## 1. Product shape: one site, two faces — **on two separate landing pages**

veravoy.com serves three audiences. **Founder decision 2026-08-04: the two faces get
their own pages, not two halves of one page.** A traveler doesn't care about post
scheduling and an agency evaluating the suite shouldn't scroll past tour cards to reach
the pitch — one page doing both weakened each. `/` links across to `/for-agencies` once,
and that is the only B2B element on the traveler page.

- **B2C face (`/`) — traveler landing + read-only tour listing.** Live tours from the
  tour engine, each attributed to its agency, CTA into that agency's own contact
  channels. Turns the public face from a brochure into a working product, and
  demonstrates on the public side exactly what the B2B side sells ("your tours, listed
  and current, sending demand to you").
- **B2B face (`/for-agencies`) — the agency pitch.** Opens on the pain (unanswered
  DMs/comments — the recurring signal in `docs/product/overview.md` §2), then the three
  features, how onboarding works, why the agency's Instagram account is safe, agency
  FAQ, demo-request CTA and panel login.
- **Compliance layer.** Privacy policy, working data-deletion path, terms — hard Meta App
  Review prerequisites, at stable URLs registered in the Meta app settings.

**Not in scope:** search, compare, ranking, traveler accounts, reviews, booking or
payments. The listing is E8's (B2C index) seed, not E8 itself — E8 stays parked.

## 2. Decisions of record (founder, 2026-08-04)

- **Sold-out tours stay visible, marked `تکمیل`, sorted last. Departed tours are
  hidden.** Showing filled tours proves the data is live and demonstrates the
  capacity-flip agencies get; showing departed ones would undercut the "always current"
  claim. A tour with an *unknown* departure date is **not** hidden — unknown is not
  "past" (Invariant 4: explicit unknown, never inferred).
- **Contact CTA is phone-first; the tour's own agency-site page and Instagram follow when
  recorded.** The website action belongs to the tour (`sourceUrl`), not to the agency's
  general website channel. Trade-off accepted knowingly: a phone call happens off-platform
  where the engagement agent sees nothing, so the listing does not feed the agent's inbox
  in v1. Revisit once the agent is live
  (Instagram-first would close listing → DM → agent → qualified lead into one loop).
- **Public projection is a whitelist, not the entity.** The admin `/tours` response
  returns whole entities including `raw` (untouched scraped payload), `fingerprint`,
  `externalId`, and the agency's `licenseNumber` / `notes`. None of that is public.
  `sourceUrl` is the explicit exception: it is the agency-supplied page for this tour.
  A separate public controller and DTO exist so the admin surface can never leak by
  accident — do **not** solve this by relaxing guards on `TourController`.
- **Consent gate = `AgencyStatus.ACTIVE`.** Public display of an agency's tours is a
  *different use* than the ingestion opt-in recorded on `AgencyChannelEntity`. Agency
  activation is the deliberate onboarding moment, so only `ACTIVE` agencies' tours are
  listed. Recheck the consent wording before founding agencies onboard.
- **Client-rendered in v1.** Matches every other page in the app (SWR helpers +
  `DataView`). SEO is an explicit MVP non-goal; because the endpoint is unauthenticated,
  an SSR upgrade later is cheap.
- **Seed data for building; real tours before launch.** The DB is empty (0 tours, 0
  agencies as of 2026-08-04), so a realistic dev seed unblocks frontend work.
  ⚠️ **Launch gate: seeded tours must never be what a Meta reviewer or a prospective
  agency sees.** Real tours (crawled from a consented site, or entered manually through
  the panel) must replace the seed before the stage-1 screencast and before the site is
  linked from the Meta app settings.

## 3. Surfaces

| Route | Job | Content |
|---|---|---|
| `/tours` | The shop window | Tour cards: destination, dates, nights, price range, agency, availability badge. Filters: destination, month. Pagination / load-more. |
| `/tours/[id]` | The decision page | Full tour data, hotel-option (variant) table with stars / room basis / per-option price and availability, services, freshness stamp, agency card + phone-first contact actions, followed by the tour's own agency-site page and Instagram when recorded. |
| `/` | Traveler landing | Hero with destination search into `/tours`, latest-tours strip off the public API, traveler trust pillars, traveler FAQ, and one cross-link to `/for-agencies`. |
| `/for-agencies` | Agency landing (B2B) | Dark hero + CTAs, the problem, three features, onboarding steps, account-safety band, agency FAQ, closing CTA. Server component so it carries its own metadata. |
| `/privacy`, `/terms`, `/data-deletion` | Compliance | Stable URLs registered in the Meta app settings; shared shell in `src/components/legal/`. |

**Rendering invariant (same rule as the DM agent, third home):** a null price or capacity
renders as `نامشخص` / `برای قیمت تماس بگیرید` — never a guessed number, never a
placeholder zero. The dashboard list already implements this
(`apps/pwa/src/app/[locale]/dashboard/tours/tours.component.list.tsx`); its price-range, locale-aware
date and capacity-label formatters move to `src/libs/format/` now that two domains
render tours.

## 4. Backend build surface

New public read surface in `src/tour/`, alongside (never replacing) the admin one:

- **`tour.public.controller.ts`** — unauthenticated `GET /public/tours` (filters +
  pagination) and `GET /public/tours/:id`. No `JwtAuthGuard`, no `RolesGuard`.
- **`dtos/public-tour.dto.ts`** — the whitelist. Exposes: id, title, destination, origin,
  nights, departure/return (ISO + raw), price range + currency + basis, capacity status
  and `capacityConfirmedAt`, images, services, active variants (hotel, stars, room basis,
  price, capacity), the tour's own agency-site `sourceUrl`, and an agency block of
  **name + public contact** (phone plus the Instagram handle from
  `AgencyChannelEntity.address`). Never exposes: `raw`,
  `fingerprint`, `externalId`, `sourceChannel`, `licenseNumber`, `notes`,
  internal ids of channels/targets.
- **Visibility rules, in the service, in one place:** agency `ACTIVE`; tour
  `sourceStatus = active`; `departureDate` null **or** in the future. Ordering:
  available/unknown before `filled`, then departure date ascending with unknown-date
  tours last.
- **Throttle:** `ThrottlerModule` is registered in `app.module.ts` but **no global
  `APP_GUARD` is wired**, so nothing in the app is actually rate limited today. An
  unauthenticated endpoint is the first place that matters, so the public controller
  applies `ThrottlerGuard` explicitly (60 req/min, set for human browsing).

## 5. Frontend build surface

New public domain `apps/pwa/src/app/[locale]/tours/`, standard conventions (`tours.types.ts`,
`tours.api.ts` with SWR helpers, `tours.component.*.tsx`), wrapped in `RootLayout`,
async states through `DataView`.

- Hotlinked agency images can be missing or blocked — every card needs a placeholder
  fallback (`next.config.ts` already allows all image domains).
- The public domain's types mirror the **public DTO**, not the admin `Tour` type — they
  are deliberately different shapes and must not be shared.

## 6. Build order

1. ✅ **Public endpoint + projection DTO + visibility rules + throttle.**
   `src/tour/tour.public.controller.ts` (`GET /api/v1/public/tours`, `/:id`),
   `tour.public.service.ts`, `dtos/public-tour.dto.ts`. Verified against seeded rows:
   departed / removed / non-ACTIVE-agency tours are absent from the list *and* 404 by
   id; sold-out tours sort last; no internal field appears in the payload.
2. ✅ **`/tours` listing and `/tours/[id]` detail.** `apps/pwa/src/app/[locale]/tours/`; shared
   rendering rules extracted to `src/libs/format/format.tour.ts`. Reachable from the
   public navbar.
3. ✅ **Landings rebuilt for this product** (the boilerplate page was replaced, not
   edited — it sold an unrelated product), then **split into two pages** on the founder's
   call: `/` for travelers, `/for-agencies` for agencies (§1). Nav, footer and logo
   replaced. Copy lives in `apps/pwa/src/config/brand.config.ts` under `landing` (B2C)
   and `agencyLanding` (B2B); the FAQ accordion is shared via
   `src/components/marketing/marketing.component.faq.tsx`.
4. ✅ **E7-5 compliance pages** at stable URLs: `/privacy`, `/terms`, `/data-deletion`,
   shared shell in `src/components/legal/`, linked from the footer and from each other.
5. Replace throwaway dev rows with real tours (launch gate, §2).

### Before this goes in front of a Meta reviewer

- **The legal documents are drafts, not legally reviewed.** They describe what the system
  actually does (including sub-processors: Meta, OpenRouter, Microsoft Clarity, the SMS
  provider) but counsel must check them against the Canadian entity's obligations.
- **Contact addresses in `brand.config.ts` are placeholders** (`support@`, `privacy@` on
  veravoy.com). They are referenced from the legal pages and a reviewer will test them —
  they must resolve to a real mailbox.
- **The logo is a placeholder mark.** Replace with real branding when it exists.
- **Data deletion is an instructions URL, not a callback.** Meta accepts either. The
  signed-request callback would have to delete conversation records that don't exist yet
  (E2-M1), so it is deliberately deferred rather than stubbed.
- **`brand.config.ts` is the single copy source** — the landing, nav, footer, metadata and
  legal pages all read from it. Rebrand there, not in components.
- ⚠️ **Reviewer test credentials are a founder-owned, non-dev item.** Panel auth is
  SMS-OTP, so submitting working credentials to Meta needs an operational answer (how the
  reviewer receives a code). Like Business Verification, this runs outside the build —
  **agents should not implement an auth bypass for it.**

### Design notes worth keeping (from building step 2)

- **Sold-out is a visual state, not a filter.** Filled tours greyscale their photo, mute
  their price, swap the CTA to "مشاهده جزئیات تور", and sort last — visible proof the
  data is live without spending the traveler's attention.
- **Unknowns are designed, not blank.** A null price renders as
  "قیمت نامشخص / برای اطلاع از قیمت تماس بگیرید"; a null date as "تاریخ نامشخص". They
  read as deliberate, which is the difference between honest and broken.
- **`hotelName` null ≠ unknown hotel.** It is denormalized only for single-option tours,
  so on a multi-option tour the detail page shows "۳ گزینه" — labelling it "نامشخص"
  would contradict the hotel list directly below it.
- **Dates are human** ("۱۴ تا ۲۰ شهریور"), not `۱۴۰۵/۶/۱۴`; the detail view carries the
  year, cards don't.
- **Currency display is shared and locale-aware.** IRT uses the global Toman label
  because it is not an ISO 4217 code; standard codes such as IRR, USD, EUR and AED use
  `Intl.DisplayNames`, while an unknown code remains visible rather than being guessed.
- **Images fail often** (hotlinked from agency sites), so the fallback is a designed
  gradient keyed to the destination, never a broken-image icon.

## 7. Risks & open questions

- **Empty shop window.** The listing's whole premise is real, current content; it is only
  as convincing as the tour data behind it. Seeding is a build aid, not an answer —
  see the launch gate in §2.
- **Freshness is the credibility risk.** A sold-out tour shown as available breaks the
  exact promise the product is built on. The capacity flip must be reflected on the
  public listing, and the freshness stamp makes staleness visible rather than hidden.
- **Consent wording** for public display is assumed-covered by agency activation; confirm
  in the agency agreement before founding agencies onboard (§2).
- **Open:** whether the phone-first CTA should flip to Instagram-first once the
  engagement agent is live — revisit with phase-0b data.
