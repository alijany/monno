# Tour Destination Resolution — Data-Model Revision

**Status: implemented** (designed and landed 2026-08-08, after the locations module).
Verified end-to-end against the full world GeoNames import (170,584 cities, 205,444
aliases) and the seeded pilot tours. Two rules in §3 were added *after* real-data testing
contradicted the original design — see the disambiguation section.

Named rather than E-numbered on purpose: `docs/product/mvp.md` reserves E9 for the parked
site-builder/widget backlog item. This is a cross-cutting data-model revision, so it
follows the `tour-variants-and-pricing.md` precedent instead.

## 1. The problem

`TourEntity.destination` and `TourEntity.origin` (`tour.entity.ts:59-67`) are free-text
nullable strings, written verbatim from whatever a crawl recipe extracted. The
`locations` module (`docs/engine/locations.md`) now provides GeoNames-backed
countries/provinces/cities with fa/en names, and explicitly deferred wiring itself in.
This is that step.

Three findings make this more than "add a foreign key".

### The stored data is already wrong

`docs/e1-state.md` records two of three pilot recipes failing the M3 accuracy
gate on this exact field:

- **tukansafir** — gate FAILED on `destination`; the rule falls back to a category term
  ("خارجی" = "foreign") on multi-city tours.
- **mahbantour** — gate FAILED at 0.375; the JSON-LD breadcrumb category is sometimes
  flatly wrong (کشمیر and کنیا tours categorized "عمان") or coarser than the page
  (بالی→"اندونزی", زنگبار→"تانزانیا").

The state file is explicit that this is live data, not a comparator
artifact: *"the wrong values are sitting in the tour table today (e.g. کشمیر tour stored
with destination 'عمان')."*

Any resolution design has to assume its input includes category labels and wrong-country
values — not merely typo variants of a clean city name.

### Dedup depends on the raw string, lexically

`computeTourFingerprint`/`computeVariantFingerprint` (`tour.fingerprint.ts:52-82`) both
hard-require `destination` (`if (!input.destination || !input.departureDate) return
undefined`) and hash it through `normalizePart` (`tour.fingerprint.ts:30-40`), whose
normalization is purely lexical: Persian/Arabic digit unification, ي→ی, ك→ک, zero-width
collapse, whitespace collapse, lowercase.

So "کیش" and "جزیره کیش" hash differently and never group. Cross-agency dedup (E1-8) —
the whole point of the fingerprint — is silently brittle in exactly the way structured
locations exist to fix. **This is the payoff of the work, not a side effect.**

### Resolution cannot live in the extraction DSL

`transform.library.ts:4-15` states the constraint directly: the transform registry is the
DSL's sandbox boundary — *"A recipe can only name a transform... never define one, so
executing an untrusted/AI-generated recipe can never run foreign code."* Every transform
is pure, returns `null` rather than coercing garbage, and the executor takes no DB or
service dependency at all.

A gazetteer lookup is I/O. Adding a `resolveCity` transform would break that invariant and
give the executor a repository dependency it deliberately doesn't have. **Resolution
belongs at the sink** (`tour.sink.ts`), which already holds an EntityManager and is the
documented seam between the generic engine and the tour domain
(`docs/engine/e1-extraction-engine.md` §4).

## 2. The model

### Destination granularity is not always a city

The real extracted values above include countries ("اندونزی", "تانزانیا") as well as
cities ("کیش", "استانبول"). A city-only FK would fail to represent half the corpus, so
resolution targets either level:

```
destinationCity?     ManyToOne → CityEntity      nullable
destinationCountry?  ManyToOne → CountryEntity   nullable
originCity?          ManyToOne → CityEntity      nullable
```

`destinationCountry` is set whenever a city resolves (derived from `city.country`) and
*alone* when only country granularity could be established. That makes country-level
filtering a single indexed predicate regardless of match depth.

`originCity` is city-only and keeps no resolution status or candidates: a departure point
is always a city, and an unresolved origin only costs the storefront's origin filter, so it
has no review queue. The sink and manual entry (§6) set it on an exact match and leave it
null otherwise; the column is indexed because the storefront filters by it.

`ProvinceEntity` is deliberately **not** referenced — no observed tour destination is
province-granular, and the root `AGENTS.md` forbids designing for hypothetical futures.

### The raw string is never removed

`destination`/`origin` stay exactly as they are. They remain the provenance record and
the display/search fallback for unresolved tours. This matches the existing contract in
`tour.sink.ts:202-207`: an extraction gap is a `FIELD_MISSING` failure, never a delete.

A nullable FK **plus** preserved text is the direct translation of Invariant 4
(`docs/engine/e1-extraction-engine.md:130-132`, *"Explicit unknown, never guess"*) into
the FK layer: leave the reference null rather than pick a plausible-but-wrong city.

## 3. The resolver

### `LocationAliasEntity` — the lookup index

The importer today keeps only one preferred Persian name per place (`nameFa`). Resolution
needs every surface form a recipe might extract:

```
normalizedName  string  @Index    normalized fa/en alias or canonical name
city?           ManyToOne → CityEntity
country?        ManyToOne → CountryEntity
isPreferred     boolean            GeoNames' isPreferredName flag
source          enum               geonames | canonical | operator
```

Provider rows come from the GeoNames import, which streams `alternateNamesV2.zip` and adds
the provider's own names. The other two sources come from the admin city form
(`docs/engine/locations.md` §Managing cities).

**Exclude `isHistoric` rows.** Former names (Constantinople, Bombay, Persia) are a
false-match source, and GeoNames flags them in a dedicated column.

### The normalizer

`locations/locations.util.normalize.ts` — one shared function, reusing
`libs/utils/pipe.normalizeNumbers` and applying the same rules as `normalizePart`
(`tour.fingerprint.ts:30-40`), plus a short, **explicitly enumerated** Persian prefix
strip so "تور کیش" and "جزیره کیش" both reduce to "کیش".

That prefix list is market-specific hardening. It belongs documented in one place, for the
same reason `transform.library.ts:9-11` keeps Persian digit/Jalali/تومان handling in the
library rather than per-recipe.

### Outcomes

`LocationResolverService.resolve(text)` returns a discriminated result:

| Outcome | Meaning | FK applied? |
|---|---|---|
| `RESOLVED` | exactly one distinct place matched | yes |
| `AMBIGUOUS` | two or more distinct places matched | **no** — candidates recorded |
| `UNMATCHED` | no match | no |

Only exact matches against a normalized canonical name or alias auto-apply. Contains-,
prefix- and fuzzy-matching are **not** applied automatically — they may be surfaced as a
review suggestion, never written to the FK.

This is what makes the design safe against §1's known defect. "عمان" matches both Oman
the country and 'Omman, a 2,305-person Iranian village, so it lands as `AMBIGUOUS` and the
FK stays null — the wrong value is *flagged* rather than laundered into structured data
that later readers would trust. A fuzzy-match-and-hope design would do the opposite:
permanently encode a Kashmir tour as Oman.

### Disambiguation — two rules the original design was missing

Testing the strict "2+ matches ⇒ ambiguous" rule against the full world import showed it
over-blocks badly: **11,802** of 182,925 alias names collide, and among them were
مشهد and شیراز — two of Iran's top destinations. Both rules below compare **cities only**.
A city colliding with a *country* is a genuine granularity question population cannot
answer, so those (only 97 names) always stay ambiguous — which is precisely what keeps
عمان flagged.

| Rule | Why | Recovered |
|---|---|---|
| Ignore cities with population 0 | A place with no recorded population is gazetteer noise, not a destination. Iran's مشهد (2,307,177) was losing to a same-named Afghan place at 0. | ~1,300 names |
| One city ≥100× every rival wins | شیراز/Fars (1,249,942) vs a village of 1,995 is not a judgment call. 100× is where it stops being one. | ~630 names |

The ~7,200 collisions with genuinely comparable populations stay `AMBIGUOUS`. Neither rule
ever picks between plausible rivals — they only discard noise.

**Neither rule applies when a colliding place has the name only through an administrator**
(`canonical` or `operator` source). That name is a stated fact, not gazetteer noise, and a
manual city's population is often just not filled in. The result stays `AMBIGUOUS`, so
adding a spelling that another place already uses stops that spelling from resolving.

## 4. Sink wiring

`TourSink.mapItem` (`tour.sink.ts:209-231`) stays a pure coercion of the provider data
bag. Resolution is a distinct step after it, inside the sink, which already has DB access.

Two supporting columns make the flag actionable:

```
destinationResolution            enum    RESOLVED | AMBIGUOUS | UNMATCHED
destinationResolutionCandidates? json    populated only for AMBIGUOUS
```

Storing the colliding candidates is the entire content of an ambiguity finding — without
them a reviewer re-derives the collision by hand every time.

Same no-overwrite rule as every other field: a resolution failure never clears a
previously-resolved FK.

### Observability

Reuse the existing per-field health mechanism rather than inventing one:
`CrawlFieldHealth`/`CrawlRunHealthReport` (`crawler/jobs/crawl-health.types.ts:51-73`),
accumulated via `statsFor` (`recipe-executor.ts:648`) — the same mechanism variants
already namespace as `variants.<field>` (`recipe-executor.ts:415`).

Report resolution outcomes under a distinct `destination.resolution` scope so drift
dashboards can separate two failures that look identical in aggregate but need opposite
remediation:

| Signal | Meaning | Fix |
|---|---|---|
| `destination` fill rate drops | site stopped printing a destination | recipe repair |
| `destination.resolution` unmatched rate rises | site prints one, we can't match it | grow the alias table |

## 5. Fingerprints — the payoff

`computeTourFingerprint`/`computeVariantFingerprint` hash a **canonical destination key**
instead of the raw string:

- resolved to a GeoNames city → `city:<geonameId>`
- resolved to a manually added city → `manual-city:<manualKey>`
- resolved to a country → `country:<geonameId>`
- unresolved → `text:<normalizePart(destination)>` (today's behavior, unchanged)

**Key off `geonameId`, not the row `id`.** Row ids are assigned by a serial sequence and
are not stable across a database rebuild or a re-import; `geonameId` is GeoNames' own
permanent identifier and is already the natural key the importer upserts against
(`docs/engine/locations.md` §Entities). Hashing row ids would silently invalidate every
stored fingerprint the next time someone reseeds. A manual city has no `geonameId`, so it
uses its immutable UUID under a separate prefix; the two kinds of key can never collide, and
GeoNames keys are unchanged by it.

Existing stored fingerprints become invalid and must be recomputed — `applyChanges`
(`tour.sink.ts:195-198`) already recomputes on any field change, so a re-crawl handles it;
the backfill (§7) covers the rest. Same migration posture `tour-variants-and-pricing.md`
§6 took for the variant fingerprint split.

Verified: four spellings one agency or another actually publishes now collapse to a single
fingerprint, while an unrelated destination stays distinct and unresolved text keeps
today's behavior.

```
  کیش            -> 53ecb2559a73d596ddee14ba881b8f72
  جزیره کیش      -> 53ecb2559a73d596ddee14ba881b8f72
  Kish           -> 53ecb2559a73d596ddee14ba881b8f72
  تور کیش        -> 53ecb2559a73d596ddee14ba881b8f72

  مشهد           -> 4c44c119888ed2cef83e3fb01f757915
  خارجی          -> 6923a339325b6aa7b72a97cf9b8763fa  (unresolved, text-keyed)
```

**Transition cost, stated honestly:** a resolved tour and an unresolved copy of the same
tour will not group with each other until both resolve. That is strictly better than
today (where "کیش" and "جزیره کیش" *never* group), and it improves monotonically as alias
coverage grows — but it is not free on day one.

## 6. API, DTOs, frontend

- **Query DTOs** — `ListToursQueryDto` (`dtos/tour.dto.ts`) and `PublicToursQueryDto`
  (`dtos/public-tour.dto.ts`) gain optional `destinationCityId`/`destinationCountryId`
  **alongside** the existing free-text `destination` ILIKE filter. Both must coexist: the
  public hero search is free text, and unresolved tours have to stay findable.
- **`PublicTour`** gains a resolved-place object (`{ cityId, nameEn, nameFa }`), so the
  PWA renders a properly localized destination name instead of a raw Persian string, with
  `destination` as the fallback when null. Keeps the whitelist discipline of
  `dtos/public-tour.dto.ts` — adding a field there is what publishes it.
- **`CitySelect`** (`components/locations/locations.component.city-select.tsx`) is the
  pick-one control: it replaces the free-text مقصد and مبدأ fields in dashboard manual
  entry (agency and admin) and is the destination filter in the dashboard bar. Both are
  places where the operator means one specific city. The create/update DTOs take
  `destinationCityId`/`originCityId`; a picked id wins over the text, which the form
  sends alongside as the city's display name.
- **`DestinationSearch`** (`tours/tours.component.destination-search.tsx`) is the public
  listing's **single** "where" control — typed text and structured place in one box.
  A first attempt put `CitySelect` *beside* the search field; that was worse than either
  alone, because the API ANDs its filters, so anyone who used both got an empty result
  set. Two inputs that silently cancel each other is not something a UI should ask a
  visitor to reason about. Now: typing searches the source text live (keeping unresolved
  tours findable), picking a suggestion upgrades to the resolved place (finding tours
  whose agency spelled it differently), and editing after a pick drops back to text.
  Suggestions come from `GET /locations/places`, so they include countries: picking one
  filters by `destinationCountryId`, which matches every tour resolved inside that
  country, whichever city the agency named. The destination tiles follow the same rule:
  a tour resolved only to a country makes a country tile that filters by country.
- **Landing hero** resolves its curated popular-destination chips through
  `findCityByName` on click and navigates to `?destinationCityId=`, falling back to
  `?destination=` free text when the name doesn't resolve. It sends the typed text
  along either way, so the listing's box shows what was searched for rather than
  appearing empty. Chips stay plain strings in `brand.config.ts` — putting row ids in
  brand config would break on every reseed.
- **Review queue** — the dashboard tours table badges `ambiguous`/`unmatched`
  destinations (with the colliding candidates listed beneath) and has a
  "نیازمند بررسی مقصد" filter backed by `needsDestinationReview`. Without this the
  flagging in §3/§4 would have had nowhere to surface.

### City search must go through the alias index

`LocationsService.searchCities` queries `location_aliases`, **not** the canonical
`nameEn`/`nameFa` columns. Only ~29k of ~171k cities have a `nameFa`, so a
canonical-column search returns nothing for most Persian queries — کیش included, which
made the picker unusable in the product's default language. Results are ranked
exact-match-first, then by population, so "Kish" surfaces Kish (39,853) above Kishiwada
(205,561) instead of burying it.

Note the raw GeoNames spelling of Kish's Persian name uses Arabic ك/ي rather than Persian
ک/ی — the shared normalizer (§3) is what makes both spellings hit the same row.

## 7. Backfill

`pnpm --filter core-api tours:resolve-destinations [--apply] [--all]`
(`src/tour/tools/resolve-destinations.ts`), mirroring the `locations:import` precedent —
**dry-run by default**, reporting resolved/ambiguous/unmatched counts plus samples before
it writes anything. `--all` re-resolves every tour, for after the alias table or the
normalizer changes.

**Sequencing:** running it against today's data would correctly flag the known-bad
tukansafir/mahbantour rows as `AMBIGUOUS`/`UNMATCHED`. That is the desired behavior, but
it means backfill should follow the recipe fixes rather than precede them, to avoid
running it twice. Those fixes are a separate track — `docs/e1-state.md` already
scopes them (*"tukansafir and mahbantour need a destination-rule revision (likely
title-first ranked rules) and a re-validation"*) through the existing recipe-repair
workflow.

## 8. Explicitly out of scope

- **Recipe-rule fixes for the two failing sites** — separate track, per above.
- **Fuzzy / trigram matching.** Exact alias matching only. A `pg_trgm` index and a
  confidence threshold are a plausible later upgrade, but auto-applying fuzzy matches is
  precisely the failure mode §3 exists to prevent.
- **Province-granular destinations** — no observed need.
- **Multi-destination tours.** `docs/e1-state.md:200-201` notes multi-city tours already
  degrade to a category term. A single nullable FK does not fix that; it is a real
  remaining gap, not something this design closes.
- **Reworking the M3 validation harness.** `validation.comparator.ts:71` maps
  `destination` as `kind: 'text'` and `ground-truth.schema.ts:29` types it
  `string | null`; the LLM ground truth stays free text for now. Whether scoring should
  compare *resolved canonical names* instead is a decision for when the resolver has real
  coverage numbers.
