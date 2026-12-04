import { LocationCountry, LocationProvince } from '@/libs/locations/locations.types';

export type CitySource = 'geonames' | 'manual';

/** An admin's nudge to a place's rank in the destination box; 0 is normal. */
export const SEARCH_PRIORITIES = [2, 1, 0, -1, -2] as const;
export type SearchPriority = (typeof SEARCH_PRIORITIES)[number];

export type CityOverridableField =
  | 'country'
  | 'province'
  | 'nameEn'
  | 'nameFa'
  | 'latitude'
  | 'longitude'
  | 'population'
  | 'timezone';

export interface AdminCity {
  id: number;
  source: CitySource;
  nameEn: string;
  nameFa?: string;
  country: LocationCountry;
  province?: LocationProvince;
  latitude: number;
  longitude: number;
  population: number;
  timezone?: string;
  /** Fields an import no longer refreshes; always empty for a manual city. */
  overriddenFields: CityOverridableField[];
  searchPriority: SearchPriority;
}

export interface AdminCountry extends LocationCountry {
  searchPriority: SearchPriority;
  /** Tours the public listing shows here, its cities included. */
  liveTours: number;
}

export interface CityAlias {
  name: string;
  language: 'fa' | 'en';
}

export interface AdminCityDetail extends AdminCity {
  /** Spellings an administrator added; provider aliases are not listed. */
  aliases: CityAlias[];
}

export interface AdminCityFilters {
  q?: string;
  countryId?: number;
  provinceId?: number;
  page?: number;
  limit?: number;
}

export interface AdminCitiesResponse {
  items: AdminCity[];
  meta: { page: number; limit: number; total: number; pageCount: number };
}

export interface SaveCityDto {
  countryId?: number;
  provinceId?: number | null;
  nameEn?: string;
  nameFa?: string | null;
  latitude?: number;
  longitude?: number;
  population?: number | null;
  timezone?: string | null;
  searchPriority?: SearchPriority;
  aliases?: CityAlias[];
}

export type LocationImportStatus = 'queued' | 'running' | 'succeeded' | 'failed';
export type LocationImportStage = 'countries' | 'provinces' | 'cities' | 'names' | 'aliases';
export type LocationImportFailure =
  | 'download_failed'
  | 'unknown_country'
  | 'interrupted'
  | 'timed_out'
  | 'dispatch_failed'
  | 'error';

export interface LocationImportRun {
  id: number;
  trigger: 'dashboard' | 'cli';
  requestedBy?: string;
  /** Absent when the run covers every country. */
  countryIso2?: string;
  status: LocationImportStatus;
  stage?: LocationImportStage;
  counts: { countries: number; provinces: number; cities: number; aliases: number };
  failure?: LocationImportFailure;
  createdAt: string;
  startedAt?: string;
  finishedAt?: string;
}

export interface StartImportResponse {
  /** False when `run` was already active and nothing new was started. */
  created: boolean;
  run: LocationImportRun;
}

export function isActiveImport(run?: LocationImportRun): boolean {
  return run?.status === 'queued' || run?.status === 'running';
}

/** The place a report row's searches picked most; `removed` once it is gone. */
export interface SearchReportPlace {
  kind: 'city' | 'country';
  id: number;
  nameEn?: string;
  nameFa?: string;
  removed: boolean;
}

export interface SearchReportQuery {
  query: string;
  searches: number;
  picked: number;
  topPick: SearchReportPlace | null;
  /** 1-based; null when nothing was picked. */
  averagePosition: number | null;
}

/** The last `days` days of destination-box searches. */
export interface SearchReport {
  days: number;
  totals: { searches: number; picked: number; typed: number; cleared: number };
  topQueries: SearchReportQuery[];
  emptyQueries: { query: string; searches: number }[];
}
