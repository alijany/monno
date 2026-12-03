# Task — Manage cities and import GeoNames from the admin dashboard

Filename: `042-admin-city-management.md`.

**Written:** 2026-12-03 · **Product backlog:** none  
**Depends on:** existing Locations catalogue, city picker and tour destination resolver  
**Lands in:** this repository  
**Source:** founder request 2026-12-03 for an admin dashboard that manages cities and handles data entry

## 0. Working set

**Read:** both app guides, `docs/engine/locations.md` and §2–3 of
`docs/engine/tour-destination-resolution.md`. **Skip:** archived GeoNames decisions and
agency or partner workspace flows.

| Path | Reuse or inspect |
|---|---|
| `apps/core-api/src/locations/` | City, country, province, alias and query contracts |
| `apps/core-api/src/locations/tools/import-geonames.ts` | Existing GeoNames download and import passes |
| `apps/core-api/src/tour/tour.fingerprint.ts` | Stable destination identity used in deduplication |
| `apps/core-api/src/crawler/jobs/crawl-job.{controller,service,processor}.ts` | Platform admin guards and background job status precedent |
| `apps/pwa/src/app/[locale]/dashboard/users/page.tsx` | Admin list, filters and pagination |
| `apps/pwa/src/app/[locale]/dashboard/crawler/` | Run history, status and failure presentation |
| `apps/pwa/src/components/dashboard/dashboard.constants.route-groups.tsx` | Admin workspace navigation |

**Task-specific invariants.**

- An edit to a city's name keeps its identity and existing tour references. Equal names can
  refer to different places. The resolver must retain its ambiguous result in that case.
- Public location reads retain their existing fields. The catalogue's editing and import
  operations require the platform admin role on the API.

## 1. Outcome

A platform admin can open Cities from the admin workspace, populate the empty catalogue
from GeoNames, and add or correct a city by hand. Both routes produce cities that can be
found in the existing tour picker and used by the destination resolver.

## 2. Evidence and reason

On 2026-12-03 the production API returned empty search results. The country, province, city
and alias tables existed and had zero rows. The deployed GeoNames importer could reach
all four source files. Today it runs from a shell, upserts cities by GeoNames ID and
deletes a scope's aliases before rebuilding them. The public city search and destination
resolver both read the alias index. Those paths also depend on a stable city identity.

## 3. Decided behavior

### City list and form

- Add `/dashboard/locations` to the platform admin workspace. Show a server-paginated list
  with Persian and English name, country, province and source (`GeoNames` or `Manual`).
  Search canonical names and aliases. Filter by country and, when selected, province.
- Add and edit cities in the dashboard. Require a country, English name and valid
  latitude/longitude. Accept an optional Persian name, province from the selected country,
  population, time zone and Persian or English alternate spellings. Clear the province
  selection when the country changes. Use the existing default population of zero when
  omitted and accept coordinates on the usual latitude and longitude ranges.
- Assign an immutable UUID to manually created cities and allow them to have
  no GeoNames ID. Use a distinct stable manual-city key in tour fingerprints. Preserve
  existing GeoNames-based fingerprint keys and keep the normal city ID in public
  responses and foreign keys.
- Save city changes and affected aliases together. Index manual cities' canonical names
  and operator-added aliases using `normalizeLocationName`. Allow operators to remove
  aliases they added. Edits to imported cities are explicit overrides per field.
  Keep those overrides and operator aliases on subsequent imports, while the other
  imported fields continue to refresh. An edit saved during a run must also survive
  that run. Never merge cities based only on equal names.

### GeoNames import

- Provide an import action with **All countries** selected by default and an optional
  country scope entered as an ISO2 code. The scope selection must work while the
  catalogue is empty. Show that a country filter limits what is stored and still uses
  the shared downloads.
- Run the existing import logic as a background job using the existing Redis/BullMQ
  stack. Extract the shared importer so the CLI and dashboard use the same code and
  exclusion mechanism. Allow one active import for the catalogue across both entry
  points. Return the active run when an operator submits again while it is running.
- Keep run status and recent history across page reloads. Show who requested the run,
  scope, queued/running/succeeded/failed state, current stage, timestamps and counts
  for countries, provinces, cities and aliases. Show a safe failure reason and allow
  the admin to retry the same scope after failure. Refresh the list on completion.
- Upsert by the existing GeoNames IDs and keep manual cities outside the refresh.
  Prepare replacement aliases before removing old provider aliases and apply a
  replacement in bounded transactions. If a download or worker fails, existing
  aliases stay searchable and completed changes can be retried without duplication.
  Clean temporary downloads and surface an interrupted run as recoverable.

## 4. Scope

**In:** admin workspace entry and page, city list and edit/create form, platform-admin
API, schema changes for manual provenance and overrides, reusable GeoNames importer,
background job and run history, and localized `dashboard.locations` messages.

**Out:**

| Deferred | Boundary |
|---|---|
| Editing countries and provinces | Existing catalogue is the lookup for city entry |
| Deleting or merging cities | These operations need their own policy for tour references |
| CSV uploads, automatic sync or a new data provider | Initial data comes from GeoNames and corrections come from the form |
| Reprocessing old tours or fingerprints in bulk | Catalogue changes apply through the existing lookup and resolver |
| Running the first production import | Verify with isolated data. Production execution is a separate operator action |

## 5. Decisions and blockers

None. This brief is decision-complete.

## 6. Verification bar

- A platform admin can open Cities in fa and en. Signed-out and non-admin callers
  cannot use the admin endpoints. The public search remains available.
- From an empty catalogue, run an Iran-scoped import against deterministic fixtures.
  Reload while it is in progress, see the same run and observe the final counts.
  A second start during the active run creates no second import.
- Add and edit a city with a Persian alias. The picker finds it and the resolver
  returns its stable city ID. A province from another country fails validation.
  An alias also used by a different place remains ambiguous.
- Edit one field of a GeoNames city and add an operator alias. Repeat the import.
  The edited field, the alias, city ID and a linked tour survive while a separate
  unedited provider field refreshes. Existing GeoNames fingerprint keys stay identical.
- Interrupt the alias stage and retry. The previously searchable catalogue remains
  readable, no duplicate rows appear, and the dashboard records the resulting state.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Catalogue management or import procedure | `docs/engine/locations.md` under Import pipeline and API surface |
| Manual city identity in destination matching | Relevant identity section in `docs/engine/tour-destination-resolution.md` |
