import { LocationCountry, LocationProvince } from '@/libs/locations/locations.types';

export type CitySource = 'geonames' | 'manual';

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
