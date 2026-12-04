# Locations (GeoNames)

**Status:** infrastructure landed. Tour destination integration is implemented separately
in `tour-destination-resolution.md`; other product entities are not wired in. This
document owns the GeoNames data, importer, city management, API, and shared picker. “E9” remains the stable
backlog ID for the parked site-builder/widget in `docs/product/mvp.md`.

## The problem

Nothing in the platform has a structured concept of a place. `TourEntity.destination`
and `TourEntity.origin` (`apps/core-api/src/tour/tour.entity.ts`) are free-text nullable
strings — intentionally so, per Invariant 4 (never guess a missing fact), but that also
means there's no way to filter tours by an actual city, compare "same destination"
across agencies, or show a distance/map. No other entity (agency, user) has a
city/country field at all. Every future feature that needs a real place — a destination
picker, an agency address, a "tours near me" filter — would otherwise reinvent this from
scratch, badly, one free-text field at a time.

This doc adds the primitive: `CountryEntity` / `ProvinceEntity` / `CityEntity`, seeded
from [GeoNames](https://www.geonames.org/), with English (native to the source data) and
Persian (the platform's other supported locale, per the root `AGENTS.md`) names.

## Data source and scope

GeoNames publishes plain tab-separated dumps at `download.geonames.org/export/dump/`.
Three files back this module, in order of dependency:

| File | Feeds | Size |
|---|---|---|
| `countryInfo.txt` | `CountryEntity` | ~250 rows |
| `admin1CodesASCII.txt` | `ProvinceEntity` (GeoNames' "admin1" = state/province/ostan) | ~4,000 rows |
| `cities1000.zip` | `CityEntity` (populated places, population ≥ 1000) | ~140,000 rows |
| `alternateNamesV2.zip` | `nameFa` on all three tables | all languages, all places — filtered on import |

**Why `cities1000`, not `allCountries.txt`:** GeoNames' full gazetteer is ~12M rows —
every hamlet, peak, and river on Earth. `cities1000` is populated *places* only, at a
population floor that still captures effectively every real travel/address destination,
at ~1000x less data. Two other tiers exist (`cities5000`, `cities15000`, coarser;
`cities500`, finer) — swapping the constant in `locations.constants.ts` is the only
change needed to move tiers.

**Why not `allCountries.txt` + PostGIS for proximity search:** out of scope for this
pass. `docker-compose.yml`'s `db` service is plain `postgres:15` — no PostGIS extension
enabled. Earlier project guidance described it as "postgis"; that was a pre-existing
documentation/reality mismatch, not something this change fixes. Nearest-city / distance queries
are a real future need but require infrastructure (the extension, `geography` columns,
GiST indexes) this pass doesn't add.

## Translation strategy: sibling columns, not a translations table

Every backend entity in this codebase stores plain single-language strings — there was no
existing i18n-entity pattern to follow. Two designs were available: a separate
`location_translations(entity_type, entity_id, locale, name)` table, or `nameEn`/`nameFa`
columns directly on each entity. This lands on **sibling columns**:

- It matches the flat, denormalized style of every other entity here (`TourEntity`,
  `AgencyEntity`) — no new abstraction layer for a two-locale platform to carry.
- The product supports exactly two locales by design (`AGENTS.md`: "Do not add a
  language switcher — the locale is negotiated automatically"). A translations table
  earns its cost at N-locale scale; at N=2 it's pure overhead.
- Adding a third locale later is a column + an importer language code, not a schema
  migration to a join table.

`nameEn` comes free from GeoNames' own `name`/`asciiname` columns (already English/Latin
transliteration). `nameFa` is populated by a separate importer pass over
`alternateNamesV2.zip`, filtered to `isolanguage = 'fa'` — see below.

## Entities

```
apps/core-api/src/locations/
  country.entity.ts     CountryEntity   — geonameId, iso2, iso3, nameEn, nameFa?, continent, capital?
  province.entity.ts    ProvinceEntity  — geonameId, country FK, code ("IR.07"), nameEn, nameFa?
  city.entity.ts         CityEntity     — geonameId? or manualKey?, country FK, province FK?, nameEn,
                                           nameFa?, latitude, longitude, population, timezone?,
                                           overriddenFields
  location-alias.entity.ts       LocationAliasEntity (tour-destination-resolution.md §3)
  location-import-run.entity.ts  LocationImportRunEntity — one import, its progress and outcome
  locations.constants.ts
  locations.module.ts
  locations.controller.ts        public, unauthenticated
  locations.service.ts           3 injected repos, read-only
  locations-admin.controller.ts  platform admin only: cities and imports
  locations-admin.service.ts     the city editor
  locations.geonames.importer.ts the import itself, shared by dashboard and CLI
  location-import.service.ts     run ownership: claim, lease, outcome, recovery
  location-import.processor.ts   Bull worker
  dtos/                          query/body DTOs + response types
  tools/import-geonames.ts       CLI over location-import.service.ts
```

All extend the shared `BaseEntity` (`src/libs/orm/orm.entity.base.ts`) — auto
integer id, `created_at`/`updated_at`. `geonameId` is a `@Unique` column on the three place
entities: it's GeoNames' own id, and it's the natural key the importer upserts against, so
re-running the import never appends duplicate rows. A city an administrator added has no
`geonameId`; it carries an immutable UUID `manualKey` instead, and a check constraint
requires exactly one of the two. `province` on `CityEntity` is
nullable — a small number of GeoNames places carry no admin1.

`CityEntity.population` doubles as search ranking: an ambiguous query like "teh" should
surface Tehran before a same-prefix village, so `searchCities` orders by
`population DESC`.

## Managing cities

Platform admins manage cities at `/dashboard/locations`: a paginated list searched by
canonical name or alias and filtered by country and province, and one form for create and
edit. Countries and provinces are lookups only, apart from a country's suggestion priority. Cities cannot be deleted or merged; those
need a policy for the tours that reference them.

- **A city and its aliases save in one transaction**, so the picker and the resolver never
  see one without the other.
- **Equal names are never merged.** A second city with an existing name is a second place,
  and the resolver reports the name as ambiguous.
- **A province must belong to the city's country.** Changing the country clears the
  province.
- **Edits to an imported city are per-field overrides**, recorded in `overriddenFields`.
  Later imports keep those fields and refresh the rest. `country` and `province` are
  overridden as a pair, because refreshing one under a fixed other could pair a province
  with the wrong country. `PATCH` treats every field it receives as an edit, so a client
  must send only what the administrator changed. There is no way to drop an override yet.
- **`searchPriority` (−2…+2, default 0) nudges a place in the destination box's
  suggestions** (§API surface). It exists on cities and countries; countries are edited
  in the page's Countries tab, cities in the city form. It is not GeoNames data: imports
  never write it, and setting it on an imported city is not an override.
- **`LocationAliasEntity.source` says who may replace a row:** `geonames` rows belong to the
  importer, `canonical` rows follow names set in the form, and `operator` rows are the extra
  spellings the form adds and removes.

Saved changes apply to later searches and resolutions. Stored tours and fingerprints are
not reprocessed.

### Search insights

The page's Searches tab shows the last 30 days of the traveler's destination box: totals
and pick rate, the 20 most frequent queries with their pick rate, most-picked place and
average picked position (1-based), and the 20 most frequent queries whose list was empty.
It measures the suggestion order above and shows which places or spellings are missing.

- **One record per search session.** `DestinationSearch` opens a session when its
  debounced query returns a list, an empty one included, and ends it once: `picked` (the
  place and its 0-based position), `typed` (focus left the box with text in it) or
  `cleared` (the box was emptied). Typing alone, or leaving the page, records nothing.
  Recording is fire-and-forget; a failure never changes the box.
- **Anonymous by construction.** `location_searches` holds the normalized query (never the
  raw text), the shown list as `city:12`/`country:3` keys, the outcome, the picked index
  and the locale. It has no column for a user, IP, session or agent, and the endpoint
  ignores a signed-in caller's token. Ids are not checked: a place deleted since shows as
  removed.
- **Kept 180 days.** A daily cron job (`LocationSearchService.purgeExpired`) deletes
  older rows. The privacy page lists this record for site visitors.

## Import pipeline

Two entry points share one importer and one run history:

- **Dashboard:** the GeoNames import tab of `/dashboard/locations`. The request records a
  run and queues a Bull job.
- **CLI:** runs the same import in its own process.

  ```
  pnpm --filter core-api locations:import [--country=IR]
  ```

Both import every country unless given one ISO2 code. The code limits what is *stored*, not
what is *downloaded*: GeoNames offers no per-country slice of these files.

**An import never runs by itself at boot.** `MigrationService`
(`src/libs/orm/orm.service.migration.ts`) generates DDL from entity metadata and has no
concept of row data, so the rows always come from an explicit request.

### Stages

1. **Countries** — `countryInfo.txt`, upserted on `geonameId`.
2. **Provinces** — `admin1CodesASCII.txt`, FK'd to the country by the admin1 code's ISO
   prefix (`"IR.07"` → country `IR`).
3. **Cities** — `cities1000.zip`, streamed line by line and upserted in batches of
   `GEONAMES_IMPORT_BATCH_SIZE` (1000). The upsert is raw SQL because each row keeps its
   own overridden fields. Deciding that inside the statement, against the row it locks, is
   what lets an edit saved during a run survive that run.
4. **Names** — `alternateNamesV2.zip` (~1.5GB uncompressed), streamed once and filtered to
   current `fa`/`en` names of places imported above. `isPreferredName` picks the Persian
   name. Nothing is written, so a failed download leaves the current aliases alone. The kept
   names are held in memory: the file is not grouped by place.
5. **Aliases** — each place's `geonames` aliases and Persian name are replaced, at most
   1000 places per transaction. A reader sees a place's old aliases or its new ones, never
   neither.

Re-running is safe: places upsert and aliases are replaced per place. Manual cities and
`canonical`/`operator` aliases are never written.

### One run at a time

- **Claim.** A partial unique index on `location_import_runs` allows one `queued` or
  `running` row. A second dashboard start returns the active run; the CLI refuses to start.
- **Lease.** The worker renews a two-minute lease every 30 seconds. Every write transaction
  first updates the run's row under its lease token, so a worker that lost its run cannot
  write.
- **Recovery.** A cron job checks every minute. A run whose lease expired is marked failed
  as `interrupted`; a run still queued after ten minutes is marked `dispatch_failed`. Its
  downloads are removed. A run longer than two hours stops as `timed_out`. Nothing restarts
  automatically: an administrator starts the import again.
- **Failure reasons** shown in the dashboard are the `LocationImportFailure` codes. The
  underlying error is only in the API log.
- **Downloads** live in a per-database, per-run directory under the system temp directory,
  removed when the run ends and, after a crash, by the next recovery or run.

## API surface

Public, unauthenticated (`locations.controller.ts`) — reference data, not tenant data:

- `GET /locations/countries?q=`
- `GET /locations/provinces?countryId=`
- `GET /locations/cities?q=&countryId=&provinceId=&limit=` — prefix match on the alias
  index, exact matches first, then by `population DESC`; default limit 20 / max 50
  (`tour-destination-resolution.md` §6).
- `POST /locations/places/searches` `{ query, results, outcome, pickedIndex?, locale }` →
  204 — one destination-box search session (§Search insights). `query` 1–80 characters;
  `results` at most 20 `{ kind, id }`; `pickedIndex` required on `picked` and inside
  `results`. Throttled to 30 per minute per client. A query that normalizes to nothing is
  accepted and not stored.
- `GET /locations/places?q=&limit=` — countries and cities in one list, for the
  traveler's destination box; default limit 6 / max 20. Same alias index and prefix
  match. Places a name equals come first, then places that start with the query; neither
  tier is ever reordered across the other. Within a tier: `searchPriority` (highest
  first), then live tours (highest first), then country before city, then a city's
  population or a country's shortest matching name, then id. At most two prefix-tier
  countries appear, the best two under that order; exact matches are never capped. The
  cap stops one typed letter from filling the list with countries. With no tours and no
  priorities this is the order the endpoint had before tours counted.
  - **Live tours** are what `publicVisibilityWhere()` lists, in every content language,
    counted per `destination_city_id` and `destination_country_id`
    (`countLiveTours` in `locations.service.ts`). A city-resolved tour also carries its
    country, so it counts toward both.
  - **Candidates** are not cut by population first: every matching country is ranked,
    and the matching cities are the best `limit` by every key except tours, plus every
    city with live tours or a positive priority. A small city with tours therefore
    surfaces even on a one-letter query that matches thousands.

Platform admin only (`locations-admin.controller.ts`):

- `GET /locations/admin/cities?q=&countryId=&provinceId=&page=&limit=` — matches anywhere in
  a canonical name or alias; `page` starts at 0.
- `GET /locations/admin/cities/:id`, `POST /locations/admin/cities`,
  `PATCH /locations/admin/cities/:id` — see §Managing cities.
- `GET /locations/admin/countries` — every country with `searchPriority` and `liveTours`.
- `PATCH /locations/admin/countries/:id` `{ searchPriority }` — the only editable country
  field.
- `GET /locations/admin/imports` — recent runs, newest first.
- `POST /locations/admin/imports` `{ countryIso2? }` → `{ run, created }`; `created` is false
  when `run` was already active.
- `GET /locations/admin/searches` — the Searches tab's 30-day report (§Search insights).

Responses return **both** `nameEn` and `nameFa` — the API stays locale-agnostic, matching
every other backend response in the repo. The frontend resolves the display string for
the active URL locale (`locations.util.ts#locationDisplayName`), the same place all other
locale logic already lives (`src/i18n/`).

## Frontend

Per the root `AGENTS.md`: *"Move code to `src/libs/` or `src/components/` only when used
across 2+ domains."* Locations is inherently cross-domain (a future destination filter,
an agency address form, anything that needs a place) — it does **not** get a routed
`src/app/[locale]/locations/` domain. The admin page is the exception: only it uses the
management endpoints, so it lives in `src/app/[locale]/dashboard/locations/`.

```
apps/pwa/src/libs/locations/
  locations.types.ts   LocationCountry/Province/City, CitySearchFilters
  locations.api.ts     useCountries(), useProvinces(countryId), useCitySearch(filters)
                        — through useSwrHelper, same toQuery() pattern as tours.api.ts
  locations.util.ts     locationDisplayName(item, locale) — the fa/en resolution point

apps/pwa/src/components/locations/
  locations.component.city-select.tsx   CitySelect — searchable combobox
```

`CitySelect` is built on Headless UI's `Combobox` (already a dependency, used by
`ui/atoms/ui.dropdown.tsx`) — no autocomplete/combobox primitive existed in the repo
before this. Its props (`value`/`onChange`/`variant`/`size`/`error`) mirror
`ui.dropdown.tsx`'s shape for drop-in consistency. Debounce follows the exact pattern
already used in `app/[locale]/tours/page.tsx` (local `useState` + `useEffect` +
`setTimeout(350)`) rather than adding a debounce dependency.

## What's explicitly not done

- **No location fields outside tours.** Tour destination resolution is now implemented
  as documented in `tour-destination-resolution.md`; agency/user addresses and other
  future consumers remain deliberately unwired.
- **No scheduled sync.** An administrator starts each import — GeoNames data changes slowly
  enough that a schedule is unjustified complexity for now.
- **No deleting or merging cities, no country/province editing, no CSV upload.**
- **No PostGIS / distance queries** — see "Data source and scope" above.
- **No fuzzy/trigram search.** City search is prefix-only (`LIKE 'q%'`); substring or
  typo-tolerant search would need a `pg_trgm` GIN index, deferred until a real UX need
  shows up.
