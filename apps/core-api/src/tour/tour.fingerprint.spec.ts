import {
  computeTourFingerprint,
  computeVariantFingerprint,
} from './tour.fingerprint';

/**
 * Fingerprints are stored, so the literal hashes below are the contract: a
 * change to how a GeoNames place is keyed would orphan every stored row.
 */
describe('tour fingerprint destination identity', () => {
  const trip = {
    departureDate: new Date('2026-08-14'),
    returnDate: new Date('2026-08-18'),
    nights: 4,
    flightType: 'direct',
  };

  it('keeps the stored keys of GeoNames places', () => {
    expect(
      computeTourFingerprint({
        ...trip,
        destinationCity: { geonameId: 112931 },
      }),
    ).toBe('5a9d4d043af7f9b0f95bd28be4ebd6de');
    expect(
      computeTourFingerprint({
        ...trip,
        destinationCountry: { geonameId: 298795 },
      }),
    ).toBe('2b7f3658e53cf7ee70945040e94d1742');
  });

  it('keys manual cities by their own identity, not by name', () => {
    const manual = (manualKey: string) => ({
      ...trip,
      destination: 'Laft',
      destinationCity: { geonameId: null, manualKey },
    });
    const first = manual('0b8f6f0e-6c39-4a0c-9a55-0f6f3a1f7a01');
    const second = manual('0b8f6f0e-6c39-4a0c-9a55-0f6f3a1f7a02');

    for (const compute of [computeTourFingerprint, computeVariantFingerprint]) {
      const keys = [
        compute(first),
        compute(second),
        compute({ ...trip, destinationCity: { geonameId: 112931 } }),
        compute({ ...trip, destination: 'Laft' }),
      ];
      expect(keys.every(Boolean)).toBe(true);
      expect(new Set(keys).size).toBe(keys.length);
      expect(compute(first)).toBe(compute({ ...first, destination: 'لافت' }));
    }
  });
});
