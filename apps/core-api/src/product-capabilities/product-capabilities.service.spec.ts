import { ConfigService } from '@nestjs/config';
import { Logger } from '@nestjs/common';
import { ProductCapabilitiesService } from './product-capabilities.service';
import { ProductCapabilitiesController } from './product-capabilities.controller';

function policy(values: Record<string, string> = {}) {
  return new ProductCapabilitiesService(new ConfigService(values));
}

describe('deployment capability policy', () => {
  beforeAll(() => jest.spyOn(Logger.prototype, 'error').mockImplementation());
  afterAll(() => jest.restoreAllMocks());

  it.each([undefined, 'false', 'TRUE', '1', ' true ', 'garbage'])(
    'fails closed for flag %s',
    (flag) => {
      const availability = policy({ INSTAGRAM_ENABLED: flag });
      expect(new ProductCapabilitiesController(availability).get()).toEqual({
        instagram: false,
      });
      expect(() => availability.assertInstagram()).toThrow(
        expect.objectContaining({
          code: 'instagram.feature.unavailable',
          status: 503,
        }),
      );
    },
  );

  it.each([
    '',
    'nonsense',
    '2099-01-01T00:00:00Z',
    '2026-02-30T00:00:00Z',
    '2020-01-01',
    '2020-01-01T00:00:00+00:00',
  ])('rejects invalid/future/non-UTC cutoff %s', (cutoff) => {
    expect(
      policy({ INSTAGRAM_ENABLED: 'true', INSTAGRAM_ACTIVATED_AT: cutoff })
        .instagram,
    ).toBe(false);
    expect(Logger.prototype.error).toHaveBeenCalled();
  });

  it.each([
    '2020-01-01T00:00:00Z',
    '2020-01-01T00:00:00.1Z',
    '2020-01-01T00:00:00.12Z',
    '2020-01-01T00:00:00.123Z',
  ])('accepts valid ISO UTC cutoff %s', (cutoff) => {
    expect(
      policy({ INSTAGRAM_ENABLED: 'true', INSTAGRAM_ACTIVATED_AT: cutoff })
        .instagram,
    ).toBe(true);
  });

  it('accepts a current UTC cutoff, keeping the same epoch on restart', () => {
    const cutoff = new Date().toISOString();
    const values = {
      INSTAGRAM_ENABLED: 'true',
      INSTAGRAM_ACTIVATED_AT: cutoff,
    };
    const availability = policy(values);
    expect(availability.instagram).toBe(true);
    expect(availability.isEligibleInstagramPlan(new Date(cutoff))).toBe(true);
    expect(
      availability.isEligibleInstagramPlan(new Date(Date.parse(cutoff) - 1)),
    ).toBe(false);
    expect(policy(values).instagramActivatedAt).toEqual(
      availability.instagramActivatedAt,
    );
  });
});
