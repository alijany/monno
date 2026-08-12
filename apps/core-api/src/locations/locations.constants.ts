export const GEONAMES_BASE_URL = 'https://download.geonames.org/export/dump';

/**
 * The three source files behind the location tables (docs/engine/e9-locations.md
 * §2). `cities1000` = every populated place with population ≥ 1000 — small enough
 * (~140k rows) to seed in seconds, covers virtually every real destination.
 */
export const GEONAMES_URLS = {
  countryInfo: `${GEONAMES_BASE_URL}/countryInfo.txt`,
  admin1Codes: `${GEONAMES_BASE_URL}/admin1CodesASCII.txt`,
  cities: `${GEONAMES_BASE_URL}/cities1000.zip`,
  alternateNames: `${GEONAMES_BASE_URL}/alternateNamesV2.zip`,
};

/**
 * Only Persian is imported as a translation column — AGENTS.md's two supported
 * locales are fa/en, and English already comes for free from GeoNames' own
 * name/asciiname columns. Add an isolanguage code here to pick up another
 * locale later; no schema change needed beyond a new `name<Lang>` column.
 */
export const GEONAMES_TRANSLATION_ISO_LANGUAGE = 'fa';

/** Row batch size for the multi-row upsert inserts (import-geonames.ts). */
export const GEONAMES_IMPORT_BATCH_SIZE = 1000;

/** Default/max page size for the city typeahead search. */
export const CITY_SEARCH_DEFAULT_LIMIT = 20;
export const CITY_SEARCH_MAX_LIMIT = 50;
