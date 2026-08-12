# Locations (GeoNames)

**Status:** infrastructure landed. Tour destination integration is implemented separately
in `tour-destination-resolution.md`; other product entities are not wired in. This
document owns the GeoNames data, importer, API, and shared picker. “E9” remains the stable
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
  city.entity.ts         CityEntity     — geonameId, country FK, province FK?, nameEn, nameFa?,
                                           latitude, longitude, population, timezone?
  locations.constants.ts
  locations.module.ts
  locations.controller.ts   public, unauthenticated
  locations.service.ts      3 injected repos, read-only
  dtos/locations.dto.ts     query DTOs + LocationCountry/Province/City response types
  tools/import-geonames.ts  standalone importer (see below)
```

All three extend the shared `BaseEntity` (`src/libs/orm/orm.entity.base.ts`) — auto
integer id, `created_at`/`updated_at`. `geonameId` is a `@Unique` column on every entity:
it's GeoNames' own id, and it's the natural key the importer upserts against, so
re-running the import never appends duplicate rows. `province` on `CityEntity` is
nullable — a small number of GeoNames places carry no admin1.

`CityEntity.population` doubles as search ranking: an ambiguous query like "teh" should
surface Tehran before a same-prefix village, so `searchCities` orders by
`population DESC`.

## Import pipeline

`apps/core-api/src/locations/tools/import-geonames.ts`, run manually:

```
pnpm --filter core-api locations:import [--country=IR]
```

**This must never run from `onModuleInit`.** `MigrationService`
(`src/libs/orm/orm.service.migration.ts`) diffs MikroORM's entity metadata against the
live schema on every non-production boot and applies pending migrations automatically —
but that diff is pure DDL (tables/columns/indexes), generated from `@Entity`/`@Property`
decorators. It has no concept of row data. Adding the three entities here produces one
small auto-generated `create table` migration, exactly like any other feature module —
but the ~140k rows of actual GeoNames data have to come from an explicit, separate,
manually-invoked script, or every dev `start:dev` boot would attempt to reseed the world.
This mirrors the one existing precedent in the repo,
`src/extraction/tools/seed-pilot.ts` (`NestFactory.createApplicationContext` +
`orm.em.fork()`, run via `ts-node`, `app.close()` + `process.exit(0)` at the end) — the
only seed/import tooling that existed before this.

Steps, in dependency order:

1. **Countries** — `countryInfo.txt` (plain text) → `em.upsertMany(CountryEntity, ..., { onConflictFields: ['geonameId'] })`.
2. **Provinces** — `admin1CodesASCII.txt`, FK'd to the country by the admin1 code's ISO
   prefix (`"IR.07"` → country `IR`).
3. **Cities** — `cities1000.zip`, streamed line-by-line via `readline` (never buffered
   fully — the zip's inner file is ~140k rows) and upserted in batches of
   `GEONAMES_IMPORT_BATCH_SIZE` (1000).
4. **Persian names** — `alternateNamesV2.zip`, streamed once. This file covers every
   place on Earth in every language (~1.5GB uncompressed), so it's filtered in-flight to
   `isolanguage === 'fa'` AND a `geonameId` that was actually imported in steps 1–3
   (tracked in an in-memory `Map<geonameId, tableName>` — GeoNames ids are a single
   global id space, so one id can only belong to one of the three tables). When a place
   has more than one Persian alt name, `isPreferredName` wins. Applied as a batched
   `UPDATE ... FROM (VALUES ...)` per table/chunk — not a per-row round trip.

`--country=XX` restricts every step to one ISO2 country. It doesn't reduce what's
*downloaded* (GeoNames doesn't offer a per-country slice of `cities1000`/
`alternateNamesV2`, and the files are small enough that it doesn't matter) — it exists so
a developer can run the whole pipeline end-to-end against e.g. `IR` in seconds while
reviewing or debugging the importer, instead of a full world run.

**Re-running is safe.** Every insert goes through `upsertMany`'s
`insert ... on conflict (geoname_id) do update`; there is no append-only failure mode.

## API surface

Public, unauthenticated (`locations.controller.ts`) — reference data, not tenant data:

- `GET /locations/countries?q=`
- `GET /locations/provinces?countryId=`
- `GET /locations/cities?q=&countryId=&provinceId=&limit=` — prefix match
  (`LOWER(name) LIKE 'q%'`, via MikroORM's `$ilike`) against `nameEn` OR `nameFa`,
  ordered by `population DESC`, default limit 20 / max 50.

Responses return **both** `nameEn` and `nameFa` — the API stays locale-agnostic, matching
every other backend response in the repo. The frontend resolves the display string for
the active URL locale (`locations.util.ts#locationDisplayName`), the same place all other
locale logic already lives (`src/i18n/`).

## Frontend

Per the root `AGENTS.md`: *"Move code to `src/libs/` or `src/components/` only when used
across 2+ domains."* Locations is inherently cross-domain (a future destination filter,
an agency address form, anything that needs a place) — it does **not** get a routed
`src/app/[locale]/locations/` domain:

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
- **No scheduled sync.** The importer is a manual, re-run-when-needed script — GeoNames
  data changes slowly enough that a cron job is unjustified complexity for now.
- **No PostGIS / distance queries** — see "Data source and scope" above.
- **No fuzzy/trigram search.** City search is prefix-only (`LIKE 'q%'`); substring or
  typo-tolerant search would need a `pg_trgm` GIN index, deferred until a real UX need
  shows up.
