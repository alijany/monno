# Task — Select a shared hotel when creating a tour

Filename: `045-select-hotels-when-creating-tours.md`.

**Written:** 2026-12-04 · **Revised:** 2026-12-04 · **Product backlog:** none
**Depends on:** existing city catalog and tour variants
**Lands in:** this repository (project-only tour and hotel behavior)
**Source:** Founder request to reuse hotels across manual and crawled tours, with Namad
as the authoritative source for the initial Iranian catalog. Hotel pages and room booking
are later possibilities.

## 0. Working set

Read both app guides, `docs/e1-state.md` §Implemented contract and §Validation state,
and `docs/engine/e4-agency-shell.md` §2.7 for agency ownership.

| File | Precedent |
|---|---|
| `apps/core-api/src/locations/city.entity.ts` and `locations.resolver.service.ts` | City identity and safe name resolution |
| `apps/core-api/src/locations/locations.util.normalize.ts`, `location-alias.entity.ts`, `province.entity.ts` and `locations.service.ts` | Persian normalization, exact city aliases, province names and scoped city suggestions |
| `apps/pwa/src/components/locations/locations.component.city-select.tsx` | Existing city picker with country and province filters |
| `apps/core-api/src/locations/tools/import-geonames.ts` | Explicit operator-run import |
| `apps/core-api/src/tour/tour-variant.entity.ts`, `tour.service.ts`, `tour.me.controller.ts` | Variant identity, manual create/edit/duplicate, agency authorization and capacity |
| `apps/core-api/src/tour/tour.sink.ts` | Structured variant ingestion and destination resolution |
| `apps/core-api/src/tour/tools/resolve-destinations.ts` | Dry-run and apply for existing tours |
| `apps/pwa/src/app/[locale]/dashboard/my-tours/my-tours.component.form-modal.tsx` | Single and multiple hotel options in the agency's tour form |
| `apps/core-api/src/tour-order/tour-order.service.ts` | Orders use a variant ID and snapshot its display label |

## 1. Outcome

An agency can search for and reuse a hotel when entering a tour. If it is missing, the
agency can propose it and save the tour in the same flow. Tour extraction can connect an
option to the same hotel when the source provides enough evidence. The first operator
import produces a reviewable Kish catalog from Namad, with mapped cities and a hotel
pin where the source supplies a usable point or an operator verifies a proposed point.

## 2. Evidence and reason

- The tour form sends free-text hotel names. Both the manual write and crawl sink use the
  normalized pair of hotel name and room basis as the variant key. Orders sometimes
  identify a specific variant, and the agency may already have confirmed its capacity.
- Namigasht extracts named hotel options from a structured list. Destination extraction
  failed validation for two other pilot recipes. A tour destination alone can also be
  insufficient for identifying the hotel city on a multi-stop tour.
- On 2026-12-04 the development database contained eight tours and two named options
  (`Marina Park` and `Toranj`), both on one tour with the raw destination `Kish`. This
  supplies two development examples. Seed coverage needs a sample of agency tours.
- The [Namad portal](https://namad.mcth.ir/) supports province and county filters.
  Its [public page script](https://namad.mcth.ir/js/script.min.js?v=14021226) displays
  the detail record's `addr` and interprets optional `map` as a comma-separated pair
  in Leaflet latitude, longitude order. This was verified from the page code at
  review time. Live coordinate coverage, accuracy and the supported bulk contract
  still need a sample from the ministry.
- A read-only check on 2026-12-04 found Kish under the Namad top-level option
  `منطقه آزاد کيش` with child `کیش`. The Hormozgan dropdown returned a different
  list. A search for the hotel title `ترنج` under the Kish option returned zero rows
  with all star grades selected. Record that as a search result only.
- Local development Postgres had two IR cities (Tehran and Shiraz), both without
  province or alias rows. The local database could demonstrate a missing-catalog
  case only for Kish.

## 3. Decided behavior

### Shared hotel and agency workflow

- Each hotel has a stable Monno ID, a city from the existing location catalog, a name,
  optional Persian and Latin names and reviewed aliases, and nullable coordinates,
  address, website and stars. Keep source identity, source URL or snapshot version, and
  evidence for sourced values. An approved hotel is searchable by all authorized
  agencies. A pending agency proposal is selectable by its originating agency.
- Within each option in My Tours, search the catalog by Persian or Latin name and alias.
  Prioritize the tour's resolved city and show the city alongside each result. Allow an
  explicit search outside that city for multi-stop trips. For a missing hotel, the
  agency proposes a name and a catalog city inline. Reuse an existing pending proposal
  for the same agency, normalized name and city on retries. Save using that proposal in
  the same form flow. Existing text-only options and tours with unspecified
  accommodation retain their current display and can still be saved.
- Provide a platform operator a way to review a proposed or imported hotel, approve it
  for sharing, or link it to an existing hotel when the identity is verified. A small
  operator CLI suffices for this pass. Repoint linked options on a confirmed duplicate
  without replacing their variant rows. Same-name hotels can exist even within one city.
- Add a nullable hotel relation on the option. Keep source or saved display text for
  existing tour views and order snapshots. Use the locally verified display name for a
  new catalog selection. Keep the variant ID and capacity confirmation when attaching
  a hotel to an existing option or changing catalog metadata. Reuse the current manual
  variant editing behavior for actual changes to the room basis or hotel being offered.

### Seed from Namad and verify hotel locations

- Use an authorized download or documented feed from Namad. Request a sample of the Kish
  pilot area with a stable establishment ID, official name, property type, published
  status and grade, locality, address, website or public establishment phone, and
  available coordinates. Key reimports by the source establishment ID confirmed by the
  ministry. Keep the Monno hotel ID independent. Retain the official name, address,
  locality text and source snapshot even when the map point needs review.
- Map the feed against the portal's observed fields. The list exposes a record ID,
  establishment code, name, address, public phone, star information and services.
  The detail view also reads establishment type, activity status, degree, website,
  source province/locality and optional map point. Confirm which identifier is stable
  in the supplied export and how list/detail rows join. Preserve the source's grade,
  activity status and observation date separately. Leave an unknown grade empty.
  Registry activity, rate-sheet links and reception indicators do not set tour
  prices, room inventory or agency-confirmed capacity. Flag conflicting records for review.
- Prefer a valid point from Namad. Parse the declared coordinate format and order,
  store latitude and longitude in WGS84, and check that the point is geographically
  plausible for the stated locality. Route invalid, swapped-looking, conflicting or
  repeated default-looking points for review. Keep an empty point when only an
  approximate locality or city center is known.
- For a missing or suspect point, prefer a pin from the hotel or an authorized agency.
  Use the [Geofabrik Iran OpenStreetMap extract](https://download.geofabrik.de/asia/iran/)
  offline for additional `tourism=hotel` candidates. Search by normalized name or
  alias in the verified locality, then compare the address, public hotel phone or
  official website. Ask the operator to confirm the same property before accepting
  a fallback point. An OSM node and a building outline can describe one property.
  Record when a point represents a footprint rather than a guest entrance.
- Keep provenance for the point independently of the hotel's official details.
  Record the source, external identifier or evidence URL, point precision and
  review state. Handle ODbL attribution and applicable derivative-database obligations
  before using OSM-derived points externally. Keep existing verified points on reimport
  when the source has a gap. Surface conflicting new coordinates for review.
  See [OSM's copyright and licence](https://www.openstreetmap.org/copyright)
  and [the OSM Foundation attribution guidelines](https://osmfoundation.org/wiki/Attribution_Guidelines).
- Dry-run first. Review up to 30 Kish hotels to measure usable Namad points, confirmed
  fallback points, wrong or conflicting points, and cases with verified city only.
  Compare the reviewed hotel names against recent agency tours and report the actual
  sample size. Keep missing photos, descriptions, facilities and star ratings absent
  until the relevant source and evidence are available.

### Match Namad localities to Monno cities

1. Check that the local IR catalog has provinces, city aliases and the target
   locality before measuring source coverage. The existing setup command is
   `pnpm --filter core-api locations:import --country=IR`. Report a missing local
   catalog independently of a missing Namad record.
2. Keep Namad's parent and child IDs (when supplied), raw labels and administrative
   level. Treat them as source identifiers. Resolve the Monno country by ISO2
   `IR`. For an ordinary province, match its normalized Persian or English name
   against `ProvinceEntity` within IR. For a free zone, retain its source label
   and use a reviewed source-scoped mapping to a province or a specific locality.
   Never interpret a Namad numeric ID as a Monno or GeoNames ID.
3. Only a settlement-level label or an established, reviewed mapping may set
   `hotel.city_id` to an existing `CityEntity.id`. For settlement text, reuse
   `normalizeLocationName` and the city alias index. Scope to IR and the verified
   province **before** counting distinct city IDs with that exact alias. Automatically
   link one unique, consistent candidate. A missing province, contradictory address
   or pin, multiple candidates, and county-only text go to review. A county may
   cover several settlements. Reuse a county decision per establishment unless
   the source identifies a narrower locality.
4. The current `LocationResolverService.resolve(text)` searches worldwide and can
   resolve ties by population. Add a scoped exact-city query in the locations module
   for this import. Keep existing tour resolution behavior. For operator selection use
   `GET /locations/cities` with `countryId`, `provinceId` when known, and `q`.
   Its prefix-ranked suggestions support review. Persist a confirmed mapping with
   source scope, target and evidence so the next import can reuse it without adding
   a global alias. If a target is missing, use the existing admin city-management flow.
5. Accept the hotel pin separately from the city link. Monno stores a representative
   point per city. Distance can flag an outlier or order candidates for review.
   A nearest-city result alone cannot establish municipal boundaries or a hotel pin.

### Crawl and existing tours

- Resolve a hotel after extracting the raw option. Auto-link only on a trusted city
  and one exact match to the normalized name or a reviewed alias of an approved hotel.
  For matching, use independently verified hotel names and aliases. Leave ambiguous,
  unmatched, vague, and multi-city cases without an exact hotel city in the review
  report with their source text. Preserve an existing verified link on subsequent
  runs with incomplete evidence. Leave the existing recipe DSL and publication path
  in place.
- Provide a dry-run backfill that reports existing variant names and legacy hotel names
  stored at tour level. Update matching variant links in place on apply. Review legacy
  tour-level-only rows separately and keep their current display without manufacturing
  a sellable variant. Preserve variant keys, captured capacity, order IDs and snapshots.

## 4. Scope

The slice includes hotel records, source provenance and review, the bounded import,
the My Tours picker and inline proposal, and resolving or backfilling existing variants.

| Deferred | Prerequisite |
|---|---|
| Public hotel detail and directory | Verified hotel content and rights for each published source |
| Room rates, availability, direct booking and supplier integration | A booking supply agreement and live rates, terms and reservation confirmation |
| Larger destination rollout | Evidence from the Kish pilot and actual demand by destination |

## 5. Decisions and blockers

Namad is the approved primary source. A supported bulk feed or authorized export with
example records and reuse terms is still needed for the real import. The public
search and geography dropdowns were accessible during review. The portal also uses
a CAPTCHA on its feedback form. Bulk access and reuse terms remain unverified.
Kish is the proposed first batch because the development examples name two Kish hotels.
Fixtures can exercise staging and point validation independently of source access.

## 6. Verification bar

- A Persian and a Latin spelling resolve to the same reviewed Kish hotel. A
  same-name hotel in another city is distinguishable. An unknown hotel can be proposed
  and the tour saved by its agency in the same flow. A second agency sees the proposal
  only after approval. Verify the form in `fa` and `en`.
- A fixture with missing fields and duplicate candidates produces the expected dry-run
  counts with zero database writes. Applying it twice leaves the same records and
  preserves verified fields. A staged row cannot overwrite shared hotel content.
- A valid Namad point is stored in the intended latitude and longitude order. An
  invalid or misplaced point and two same-name hotels produce review items. A hotel
  with a verified city and no verified point can still be selected. A confirmed
  fallback point retains its own source after the next Namad import.
- Replay a fixture with the Kish free-zone parent and its city after a reviewer
  maps it to the correct IR city. A second run reuses that decision. Two
  settlements in one county can link to different cities, a duplicate alias in
  another province is excluded, and duplicates inside the chosen province stay
  under review. Missing reference data is reported separately. Check that the
  original Namad labels survive every case and the worldwide tour resolver still
  gives its previous results.
- A named option with a verified city and alias links after a crawl replay. An
  ambiguous or unspecified option retains its raw display and nullable link. A second
  replay and the backfill preserve variant IDs, captured capacity and existing order
  snapshots. A price edit on a linked manual option preserves its row ID.
- A tour with multiple hotel options still displays the correct price range and a tour
  with unspecified or legacy hotel text still loads. The dashboard API cannot expose
  another agency's pending proposal or private source data.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Variant storage and crawl matching contract | `docs/engine/tour-variants-and-pricing.md` with the implemented behavior |
| Agency tour editing behavior | `docs/engine/e4-agency-shell.md` §2.7 |
| Measured seed or crawl readiness | `docs/e1-state.md` |
