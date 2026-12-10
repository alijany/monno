/**
 * Mirrors the backend's `location.dto.ts` projections (`LocationCountry` /
 * `LocationProvince` / `LocationCity`) — a public, locale-agnostic shape.
 * Both `nameEn`/`nameFa` always come back; the caller resolves the display
 * string for the active URL locale (see `locations.util.display-name.ts`).
 */

export interface LocationCountry {
  id: number;
  iso2: string;
  iso3?: string;
  nameEn: string;
  nameFa?: string;
}

export interface LocationProvince {
  id: number;
  countryId: number;
  nameEn: string;
  nameFa?: string;
}

/** A related place's names, shown as context beside a city. */
export interface LocationName {
  nameEn: string;
  nameFa?: string;
}

export interface LocationCity {
  id: number;
  countryId: number;
  provinceId?: number;
  nameEn: string;
  nameFa?: string;
  latitude: number;
  longitude: number;
  population: number;
  /** Present on city-search results, so same-named cities read apart. */
  province?: LocationName;
  country?: LocationName;
}

export interface CitySearchFilters {
  q?: string;
  countryId?: number;
  provinceId?: number;
  limit?: number;
}

/** A destination suggestion: a country or a city (`GET /locations/places`). */
export interface LocationPlace {
  kind: 'city' | 'country';
  id: number;
  nameEn: string;
  nameFa?: string;
}

/** How a destination-box search session ended; carries nothing about who searched. */
export interface PlaceSearchRecord {
  query: string;
  results: Pick<LocationPlace, 'kind' | 'id'>[];
  outcome: 'picked' | 'typed' | 'cleared';
  pickedIndex?: number;
  locale: string;
}
