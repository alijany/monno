# Task — Preview and apply a Namad hotel import for Kish

**Written:** 2026-12-04 · **Product backlog:** none
**Depends on:** 046 hotel catalog and the source input in §5
**Lands in:** this repository (project-only)
**Source:** Founder-approved Namad pilot and dashboard import, split from 045 and 046.

## 0. Working set

Read both app guides. Follow the Cities import panel in
`apps/pwa/src/app/[locale]/dashboard/locations/`, and `location-import.service.ts`,
`location-import.processor.ts` and `tools/import-geonames.ts` under
`apps/core-api/src/locations/` for dashboard runs, retry and operator entry.
For city matching use `locations.util.normalize.ts`, `location-alias.entity.ts`,
`province.entity.ts`, `locations.service.ts` and `locations.resolver.service.ts` in the same directory.

## 1. Outcome

A platform admin previews a specific Namad snapshot, resolves uncertain matches, applies
eligible rows and can find the same run after reload. The first real batch measures Kish coverage.

## 2. Evidence and reason

The [portal](https://namad.mcth.ir/) exposes public searches. Its
[page script](https://namad.mcth.ir/js/script.min.js?v=14021226) reads the detail address and
interprets an optional map pair as latitude, longitude. On 2026-12-04 the public locality
selectors returned free zone `منطقه آزاد کيش` (34) and child `کیش` (1370).
A search under that child for type hotel (1), all grades, no title or vacancy restriction,
returned zero rows. The earlier title search for Toranj also returned zero. These observations
describe the queries only. They do not measure actual hotel or pin coverage.

## 3. Decided behavior

### Seed from Namad and verify hotel locations

- Obtain a reproducible Namad snapshot (portal list and detail records, export or feed) of the Kish
  pilot area with a stable establishment ID, official name, property type, published
  status and grade, locality, address, website or public establishment phone, and
  available coordinates. Key reimports by a verified stable source establishment ID.
  Keep the Monno hotel ID independent. Retain the official name, address,
  locality text and source snapshot even when the map point needs review.
- Map the snapshot against the portal's observed fields. The list exposes a record ID,
  establishment code, name, address, public phone, star information and services.
  The detail view also reads establishment type, activity status, degree, website,
  source province/locality and optional map point. Confirm which identifier is stable
  across snapshots and how list/detail rows join. Preserve the source's grade,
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
  If a sample of recent agency tours is available, compare its hotel names with the
  reviewed hotels and report the sample size. Keep missing photos, descriptions, facilities and star ratings absent
  until the relevant source and evidence are available.

### Match Namad localities to Monno cities

1. Search for the required pilot city in Cities, then add it there if missing. A manual city under IR and a reviewed source-scoped mapping are sufficient for the pilot, including when a province lookup is unavailable. Use province-scoped automatic matching only when that reference data exists. Report missing reference data separately from a missing Namad record.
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

### Review and apply from Hotels

- Guard uploads, previews, review, confirmation and run history with the platform-admin API guard. Share import and review operations between the dashboard and operator entry point.
- Preview the specific source snapshot to be applied. Show counts and inspectable rows for new, updated, unchanged, invalid and pending items, with reasons. Dry-run makes zero writes. Dashboard preview or cancellation leaves the catalog untouched.
- Extend the Hotels list with source, review-state and Namad-code lookup. Show official values alongside editable local values. In review, compare property, source locality, address and pin, select a catalog city with the existing picker, link a confirmed manual hotel to its Namad identity or leave a row pending. Keep the survivor's ID and any linked options intact.
- Confirm eligible rows from the reviewed snapshot. Revalidate concurrent edits and return conflicts to review. Preserve field-level manual corrections, approved pins and their provenance. Repeated confirmation or retry is idempotent. Persist progress, final counts and actionable failure reasons across reloads.

## 4. Scope

Kish pilot of up to 30 properties, including operator and dashboard verification. Public hotel
pages, other destinations, rates, room inventory and booking remain separate product decisions.

## 5. Decisions and blockers

On 2026-12-04 the founder confirmed they had checked bulk collection and commercial
use of Namad hotel data for Monno and approved both for this product.
For the live import, obtain representative source records and verify the establishment
key used to recognize the same hotel on reimport. Record the snapshot and key here.
A synthetic fixture can verify staging, city and pin review offline.
Manual hotel entry, agency selection and crawl matching proceed independently.

## 6. Verification bar

- Preview a fixture covering every result category, including an edited hotel, possible duplicate, missing reference city, ambiguous city and invalid row. Cancel, check the unchanged catalog, then review and confirm eligible rows. Reconfirm and retry a failed run. Verify counts, corrections, stable hotel IDs and no duplicates through the API. Refresh mid-run and confirm concurrent edits return to review.
- Exercise the admin page in fa and en. Agency-only clients cannot call its import, review or history API. Linking an imported identity to an existing hotel preserves its Monno ID and any existing tour-option references.
- Replay the Kish free-zone mapping, two settlements in one county, duplicate aliases inside and outside the chosen province, and a missing target city. Verify raw labels, mapping reuse and unchanged worldwide tour resolution.
- Verify coordinate order, conflicting or missing points, an independently verified fallback and a city-only hotel. Reimport a gap and a conflicting pin. Confirm provenance and the previous verified point survive.
- Using the real input, report how many Kish properties were reviewed, imported and matched to a catalog city, plus the coordinate outcomes. Report tour-name overlap only when an agency sample is available. The first-launch pilot can be verified from the Namad batch alone. Keep fixture results separate from pilot measurements.

## 7. Documentation impact

Record the source identity, city mapping, field and pin provenance, and admin import contract in
`docs/engine/tour-variants-and-pricing.md`. Record measured pilot coverage and remaining
operational blockers in `docs/e1-state.md`.
