# Task — Let agencies default to per-person prices and instant checkout

**Written:** 2026-12-05 · **Product backlog:** E10-7, E10-12 (`docs/product/mvp.md`)
**Depends on:** nothing
**Lands in:** this repository — see `AGENTS.md` §Boilerplate and derived projects
**Source:** founder requirements 2026-12-05 (pricing model and booking; instant checkout),
after a local namigasht booking ran the quote path only because the crawl stored no price
basis.

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns whether it
is queued or in the backlog. A `ready`/`decision-complete` brief has no unresolved choice;
unresolved choices make it `blocked`.

## 0. Working set

**Read:** `apps/core-api/AGENTS.md`, `apps/pwa/AGENTS.md`,
`docs/engine/partner-sales.md` §Bookings (the **Capacity** and **Path** bullets),
`docs/engine/tour-variants-and-pricing.md` §9 Mixed-currency prices.
**Do not read:** the extraction executor or recipe DSL (this brief changes no recipe),
`docs/archive/`, payment-provider code.

**Files and precedents.**

```text
apps/core-api/src/agency/agency.entity.ts                 gains the two settings
apps/core-api/src/agency/agency.me.controller.ts          PUT website/declined = precedent for an owner-only website setting door (CHANNEL_MANAGE)
apps/core-api/src/agency/dtos/agency.dto.ts               UpdateAgencyDto = the admin edit (PATCH agencies/:id)
apps/core-api/src/tour/tour.price.ts                      home for the effective-basis helper (beside tourPriceParts/variantPriceParts)
apps/core-api/src/tour-order/tour-order.service.ts        path decision (`immediate = …`), finalUnitPrice, suggestedAmount
apps/core-api/src/tour/tour.public.service.ts             public tour + variant projection (basis)
apps/core-api/src/tour/dtos/my-tour.dto.ts                agency projection (basis)
apps/core-api/src/partner-selection/partner-selection.service.ts   partner/storefront projection (`basis: tour.priceBasis`)
apps/pwa/src/app/[locale]/dashboard/agency/website/website.component.card.tsx      agency website settings UI
apps/pwa/src/app/[locale]/dashboard/agencies/agencies.component.crawl-setup.tsx     admin per-agency website section
apps/pwa/src/app/[locale]/tours/tours.component.book-form.tsx                       traveler count + immediate total (already present)
```

**Task-specific invariants.**

- A basis the recipe extracted from the page always wins. The agency default only fills
  `unknown`, and only on crawled tours (`sourceChannel` set). A manual tour's basis is what
  its form stated, including an explicit «نامشخص».
- The default is resolved when the tour is read. Never write it into `priceBasis`: a write
  would be indistinguishable from an extracted basis, and changing the setting must take
  effect at once without a backfill.
- Any seat count the agency entered is still enforced on both paths
  (`tour_order.sold_out`, `tour_order.insufficient_seats`).

## 1. Outcome

An agency's crawled tours are treated as per-person by default, so a traveler who picks a
hotel and a number of travelers sees the total in toman and pays it straight away. Agency
owners and platform admins can change the default basis or turn instant checkout off for
the agency. With it off, or when the price isn't final, the booking goes to the agency for a
price first, as today.

## 2. Evidence and reason

- Observed locally on 2026-12-05: crawled namigasht tour 31 stored `price_basis = unknown`,
  because the recipe has no basis rule. Its booking (VV-2KB4B9) went down the `quote` path.
  The page lists each hotel's price under a «دو تخته» column, which by Iranian industry
  convention is per person in a double room.
- `finalUnitPrice` returns null unless the basis is `PER_PERSON`.
- `immediate = tour.seatCapacity != null && unit != null`. A crawled tour almost never has
  an entered seat count, so it can never check out instantly.
- Traveler count and the total already exist. The book form sends `travelerCount`, and an
  immediate order snapshots `amountMinor = unit × travelers`. This brief only has to make
  that path reachable.

## 3. Decided behavior

**Settings.**
- `AgencyEntity` gains `defaultPriceBasis: TourPriceBasis` (default `per_person`) and
  `instantCheckout: boolean` (default `true`). Existing agencies migrate to those defaults.
- They are agency-level because an agency has one website channel, and a channel row can be
  replaced when its URL changes.
- Agency side:
  - `PUT agencies/me/website/settings {defaultPriceBasis, instantCheckout}` requires
    `CHANNEL_MANAGE`, which is owner-only. Follow `setWebsiteDeclined`.
  - It answers with the same `MyAgencyResponse`, now carrying both values.
- Admin side: both fields are added to `UpdateAgencyDto` (`PATCH agencies/:id`) and to the
  admin agency payload.

**Effective basis.**
- `effectivePriceBasis(source, tour)` lives in `tour.price.ts`. `source` is the variant when
  one applies, else the tour.
- It returns the source's basis, except when that basis is `unknown` and
  `tour.sourceChannel` is set. In that case it returns `tour.agency.defaultPriceBasis`.
- Every reader that reports or acts on a basis uses it:
  - the public tour and variant projection,
  - the my-tours item,
  - the partner-selection/storefront item,
  - `finalUnitPrice`,
  - `suggestedAmount`.
- Readers must load `agency` (most already populate it).

**Path.**
- `immediate` when all of these hold:
  - the agency's `instantCheckout` is on;
  - `finalUnitPrice` returns a unit, which now uses the effective basis;
  - any entered seat capacity seats the party.
- An unknown seat count no longer blocks instant checkout (founder decision 2026-12-05).
- The paid immediate order keeps today's post-payment final-decision window: the agency
  finalizes or declines, and a decline means a refund. Holds, the checkout deadline and the
  final-decision tick are unchanged.
- Otherwise the path is `quote`. The quote prefill (`suggestedAmount`) uses the effective
  basis too, so a per-person default prefills price × travelers.

**UI.**
- The agency website page gets a «تنظیمات قیمت و رزرو» section, shown whether or not a
  website is registered, since instant checkout also covers manual tours. It has:
  - a basis select using the `dashboard.myTours.priceBasis` labels;
  - an instant-checkout switch with one sentence explaining each state.
- Members see it read-only.
- The admin agency page shows the same two controls in its website section.
- fa first, then en.

## 4. Scope

**In:**

- Migration, entity, DTOs, the agency and admin routes, and the helper wired into the
  readers listed above.
- The path rule change, plus its spec in `tour-order` tests.
- The two settings UIs and their copy.

**Out:**

| Deferred | Why it stays out |
|---|---|
| A price-basis rule in the namigasht recipe | The agency default now covers it; recipes still may extract a basis per page |
| Choosing a departure, per-departure seats | 051 |
| Changing hold/final-decision durations | Engineering defaults owned by `partner-sales.md` |

## 5. Decisions and blockers

None — this brief is decision-complete. Recorded 2026-12-05:
- instant checkout is allowed with an unknown seat count, relying on the post-payment agency
  decision;
- both settings are agency-level and edited from the website settings.

## 6. Verification bar

- **Default per-person, instant checkout on:** a crawled tour with stored basis `unknown`
  reads `priceBasis: "per_person"` from `GET /public/tours/:id`.
- **Instant booking:** `GET tour-orders/preview` for 2 travelers on a priced hotel option
  returns `path: "immediate"` with `amountMinor` = toman unit × 2. A mixed-currency option
  converts at the current rate.
- **Instant checkout off** (as owner, `PUT agencies/me/website/settings`): the same preview
  returns `quote`.
- **Basis per room:** the preview returns `quote`, and `suggestedAmountMinor` is null on the
  agency booking.
- **Manual tour:** a manual tour saved with basis «نامشخص» stays `unknown`.
- **Entered seat count:** with capacity 1 and 2 travelers, the booking is refused as
  `tour_order.insufficient_seats`.
- **Permissions:**
  - an agency member gets 403 on the settings route;
  - an admin changes both settings through `PATCH agencies/:id`;
  - the change shows on the next public read, with no crawl.
- **Rendered:** the website page settings section in fa and en at desktop and 390px.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | `docs/engine/partner-sales.md` §Bookings **Path** bullet; `docs/engine/tour-variants-and-pricing.md` (price basis default); `docs/engine/e4-agency-shell.md` §2.4 Website channel |
| Milestone status, blocker, or next step | `docs/e1-state.md` if it lists the quote-only behavior |
| Product scope, priority, or gate | none |
