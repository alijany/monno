import { PlaceCandidate, rankPlaces } from './locations.util.place-ranking';

/**
 * The suggestion order's promises: with nothing set it is the order travelers
 * already know, tours and priority only reorder places inside a tier, and one
 * typed letter never fills the list with countries.
 */
describe('rankPlaces', () => {
  const city = (
    id: number,
    population: number,
    extra: Partial<PlaceCandidate> = {},
  ): PlaceCandidate => ({
    kind: 'city',
    id,
    exact: false,
    searchPriority: 0,
    liveTours: 0,
    population,
    matchLength: 4,
    ...extra,
  });
  const country = (
    id: number,
    matchLength: number,
    extra: Partial<PlaceCandidate> = {},
  ): PlaceCandidate => ({
    kind: 'country',
    id,
    exact: false,
    searchPriority: 0,
    liveTours: 0,
    population: 0,
    matchLength,
    ...extra,
  });
  const order = (places: PlaceCandidate[], limit = 6) =>
    rankPlaces(places, limit).map((place) => `${place.kind}:${place.id}`);

  it('keeps the previous order when no place has tours or priority', () => {
    expect(
      order([
        city(1, 500),
        country(20, 9),
        city(2, 900, { exact: true }),
        country(21, 5, { exact: true }),
        country(22, 4),
        country(23, 6),
        city(3, 700),
      ]),
    ).toEqual([
      // exact: country before city
      'country:21',
      'city:2',
      // prefix: two countries, shortest name first, then cities by population
      'country:22',
      'country:23',
      'city:3',
      'city:1',
    ]);
  });

  it('puts a small city with tours above a larger one without', () => {
    expect(
      order([city(1, 8_000_000), city(2, 40_000, { liveTours: 3 })]),
    ).toEqual(['city:2', 'city:1']);
  });

  it('orders by priority before tours, and tours before kind', () => {
    expect(
      order([
        country(10, 4, { liveTours: 1 }),
        city(1, 10, { liveTours: 5 }),
        city(2, 10, { searchPriority: 2 }),
        city(3, 9_000_000, { searchPriority: -2, liveTours: 9 }),
        city(4, 1),
      ]),
    ).toEqual(['city:2', 'city:1', 'country:10', 'city:4', 'city:3']);
  });

  it('never lifts a prefix match above an exact one', () => {
    expect(
      order([
        city(1, 9_000_000, { searchPriority: 2, liveTours: 50 }),
        city(2, 10, { exact: true, searchPriority: -2 }),
      ]),
    ).toEqual(['city:2', 'city:1']);
  });

  it('caps prefix countries at two, choosing the best ranked', () => {
    expect(
      order([
        country(1, 3, { liveTours: 1 }),
        country(2, 9, { liveTours: 4 }),
        country(3, 5, { liveTours: 2 }),
        city(7, 100),
      ]),
    ).toEqual(['country:2', 'country:3', 'city:7']);
  });

  it('never caps exact countries', () => {
    expect(
      order([
        country(1, 4, { exact: true }),
        country(2, 4, { exact: true }),
        country(3, 4, { exact: true }),
        country(4, 6),
      ]),
    ).toEqual(['country:1', 'country:2', 'country:3', 'country:4']);
  });

  it('stops at the limit', () => {
    expect(order([city(1, 3), city(2, 2), city(3, 1)], 2)).toEqual([
      'city:1',
      'city:2',
    ]);
  });
});
