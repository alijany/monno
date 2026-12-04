/**
 * The destination box's suggestion order (docs/engine/locations.md §API
 * surface), kept apart from the queries that find candidates so the rules can
 * be tested without a database.
 */

/**
 * How many countries that only *start with* the query a place search shows.
 * Without a cap, one typed letter would fill the list with countries and hide
 * every city. Exact matches are never capped.
 */
export const PLACE_SEARCH_PREFIX_COUNTRIES = 2;

/** One place whose alias matched the query, with everything it ranks by. */
export interface PlaceCandidate {
  kind: 'city' | 'country';
  id: number;
  /** Some alias of the place equals the normalized query. */
  exact: boolean;
  searchPriority: number;
  /** Tours the public listing shows for this place. */
  liveTours: number;
  /** Cities only; a country has none. */
  population: number;
  /** The shortest matching alias; how countries order once all else ties. */
  matchLength: number;
}

/**
 * Order within one tier: priority, live tours, country before city, then the
 * most populous city or the country whose name is closest to complete, then
 * id for a stable order.
 */
export function comparePlaces(a: PlaceCandidate, b: PlaceCandidate): number {
  return (
    b.searchPriority - a.searchPriority ||
    b.liveTours - a.liveTours ||
    kindRank(a) - kindRank(b) ||
    (a.kind === 'city'
      ? b.population - a.population
      : a.matchLength - b.matchLength) ||
    a.id - b.id
  );
}

/**
 * Exact matches, then prefix matches, each tier in {@link comparePlaces}
 * order. Priority and tours reorder places inside a tier and never move one
 * across it. Only the best {@link PLACE_SEARCH_PREFIX_COUNTRIES} prefix
 * countries are kept.
 */
export function rankPlaces(
  candidates: PlaceCandidate[],
  limit: number,
): PlaceCandidate[] {
  const sorted = [...candidates].sort(comparePlaces);
  let prefixCountries = 0;
  const prefix = sorted.filter(
    (place) =>
      !place.exact &&
      (place.kind === 'city' ||
        ++prefixCountries <= PLACE_SEARCH_PREFIX_COUNTRIES),
  );
  return [...sorted.filter((place) => place.exact), ...prefix].slice(0, limit);
}

function kindRank(place: PlaceCandidate): number {
  return place.kind === 'country' ? 0 : 1;
}
