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

/** Default/max length of the destination box's country-and-city suggestions. */
export const PLACE_SEARCH_DEFAULT_LIMIT = 6;
export const PLACE_SEARCH_MAX_LIMIT = 20;

/**
 * An administrator's nudge to where a city or country ranks in the destination
 * box's suggestions (docs/engine/locations.md §API surface). 0 leaves the order
 * to live tours and population. Never GeoNames data: no import writes it.
 */
export const SEARCH_PRIORITY_MIN = -2;
export const SEARCH_PRIORITY_MAX = 2;

/**
 * City fields an administrator can pin against later imports, with the column
 * the importer's upsert guards. `country` and `province` are pinned as a pair:
 * a province is only valid inside its country, so refreshing one under a pinned
 * other could store a province from a different country.
 */
export const CITY_OVERRIDE_COLUMNS = {
  country: 'country_id',
  province: 'province_id',
  nameEn: 'name_en',
  nameFa: 'name_fa',
  latitude: 'latitude',
  longitude: 'longitude',
  population: 'population',
  timezone: 'timezone',
} as const;

export type CityOverridableField = keyof typeof CITY_OVERRIDE_COLUMNS;

/** Who wrote an alias row, and therefore who may replace it. */
export enum LocationAliasSource {
  /** Built by the importer, and replaced by it on every run. */
  GEONAMES = 'geonames',
  /** A name set in the city form; follows the city's own name fields. */
  CANONICAL = 'canonical',
  /** An extra spelling an administrator added, and may remove. */
  OPERATOR = 'operator',
}

// --- GeoNames import runs ------------------------------------------------

export const LOCATION_IMPORTS_QUEUE = 'location-imports';

export enum LocationImportStatus {
  QUEUED = 'queued',
  RUNNING = 'running',
  SUCCEEDED = 'succeeded',
  FAILED = 'failed',
}

/** Statuses that hold the catalogue: at most one run is in one of these. */
export const ACTIVE_LOCATION_IMPORT_STATUSES = [
  LocationImportStatus.QUEUED,
  LocationImportStatus.RUNNING,
];

export enum LocationImportStage {
  COUNTRIES = 'countries',
  PROVINCES = 'provinces',
  CITIES = 'cities',
  /** Downloading and reading the alternate names; writes nothing. */
  NAMES = 'names',
  /** Replacing provider aliases, a bounded batch at a time. */
  ALIASES = 'aliases',
}

export enum LocationImportTrigger {
  DASHBOARD = 'dashboard',
  CLI = 'cli',
}

/** Safe to show an administrator; the underlying error stays in the API log. */
export enum LocationImportFailure {
  DOWNLOAD_FAILED = 'download_failed',
  UNKNOWN_COUNTRY = 'unknown_country',
  INTERRUPTED = 'interrupted',
  TIMED_OUT = 'timed_out',
  DISPATCH_FAILED = 'dispatch_failed',
  ERROR = 'error',
}

/**
 * Run ownership. The worker renews its lease every RENEW; a lease not renewed
 * for LEASE means the worker is gone. DEADLINE bounds a run whose download
 * hangs while the worker keeps renewing. A run still QUEUED after QUEUE_LIMIT
 * was lost by the queue: nothing else ever waits ahead of it.
 */
export const LOCATION_IMPORT_LEASE_RENEW_MS = 30_000;
export const LOCATION_IMPORT_LEASE_MS = 120_000;
export const LOCATION_IMPORT_DEADLINE_MS = 2 * 60 * 60_000;
export const LOCATION_IMPORT_QUEUE_LIMIT_MS = 10 * 60_000;

/**
 * How one destination-box search session ended (docs/engine/locations.md
 * §Search insights): a suggestion chosen, the text left as a text search, or
 * the box emptied.
 */
export enum LocationSearchOutcome {
  PICKED = 'picked',
  TYPED = 'typed',
  CLEARED = 'cleared',
}

/** Longest query and longest shown list a search record accepts. */
export const LOCATION_SEARCH_QUERY_MAX = 80;
export const LOCATION_SEARCH_RESULTS_MAX = 20;

/** Search records are deleted this many days after they were made. */
export const LOCATION_SEARCH_RETENTION_DAYS = 180;

/** The admin report's window and the length of each of its lists. */
export const LOCATION_SEARCH_REPORT_DAYS = 30;
export const LOCATION_SEARCH_REPORT_LIMIT = 20;
