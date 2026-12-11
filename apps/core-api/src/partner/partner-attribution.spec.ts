import { PartnerOfferStatus } from 'src/partner-offer/partner-offer.constants';
import { PartnerOfferEntity } from 'src/partner-offer/partner-offer.entity';
import { PartnerAttributionEntity } from './partner-attribution.entity';
import {
  ATTRIBUTION_WINDOW_MS,
  bookingPath,
  PartnerAttributionService,
  tourPath,
} from './partner-attribution.service';
import {
  HANDOFF_TOKEN_TTL_SECONDS,
  readPartnerAttributionCookie,
  signHandoffToken,
  verifyHandoffToken,
} from './partner-attribution.token';
import { PartnerStatus } from './partner.constants';
import { PartnerEntity } from './partner.entity';

const SECRET = 'a'.repeat(64);
const NOW = 1_800_000_000;
const KEY = '1f0c8c52-6c43-4f55-9d7e-2d0d7f1b9a10';
const OTHER_KEY = '2a1d9d63-7d54-4a66-8e8f-3e1e8a2c0b21';

describe('hand-off token', () => {
  const payload = { p: 3, o: 7, iat: NOW };

  it('round-trips a token we signed', () => {
    const token = signHandoffToken(SECRET, payload);
    expect(verifyHandoffToken(SECRET, token, NOW + 10)).toEqual({
      status: 'valid',
      payload,
    });
  });

  it('refuses a tampered payload or signature, and another secret', () => {
    const token = signHandoffToken(SECRET, payload);
    const [segment, signature] = token.split('.');
    const forged = Buffer.from(JSON.stringify({ ...payload, p: 4 })).toString(
      'base64url',
    );
    for (const bad of [
      `${forged}.${signature}`,
      `${segment}.${signature.slice(0, -2)}xx`,
      `${segment}.${signature}x`,
    ]) {
      expect(verifyHandoffToken(SECRET, bad, NOW).status).toBe('invalid');
    }
    expect(verifyHandoffToken('b'.repeat(64), token, NOW).status).toBe(
      'invalid',
    );
  });

  it('refuses things that are not tokens', () => {
    for (const bad of [undefined, '', 'abc', 'a.b.c', ['x', 'y'], 42]) {
      expect(verifyHandoffToken(SECRET, bad, NOW).status).toBe('invalid');
    }
    const garbage = signHandoffToken(SECRET, { p: -1, o: 7, iat: NOW });
    expect(verifyHandoffToken(SECRET, garbage, NOW).status).toBe('invalid');
  });

  it('expires after 24 hours but keeps the verified payload', () => {
    const token = signHandoffToken(SECRET, payload);
    expect(
      verifyHandoffToken(SECRET, token, NOW + HANDOFF_TOKEN_TTL_SECONDS).status,
    ).toBe('valid');
    expect(
      verifyHandoffToken(SECRET, token, NOW + HANDOFF_TOKEN_TTL_SECONDS + 1),
    ).toEqual({ status: 'expired', payload });
  });

  it('refuses an issue time in the future beyond clock skew', () => {
    const token = signHandoffToken(SECRET, { ...payload, iat: NOW + 3600 });
    expect(verifyHandoffToken(SECRET, token, NOW).status).toBe('invalid');
  });
});

describe('readPartnerAttributionCookie', () => {
  it('reads a well-formed id among other cookies', () => {
    expect(
      readPartnerAttributionCookie({
        headers: { cookie: `NEXT_LOCALE=fa; vv_partner_attr=${KEY}; x=1` },
      }),
    ).toBe(KEY);
  });

  it('ignores a missing or malformed value', () => {
    expect(readPartnerAttributionCookie({ headers: {} })).toBeUndefined();
    expect(
      readPartnerAttributionCookie({
        headers: { cookie: 'vv_partner_attr=not-an-id' },
      }),
    ).toBeUndefined();
  });
});

describe('tourPath', () => {
  it('prefixes only the non-default locale', () => {
    expect(tourPath({ id: 5, contentLanguage: 'fa' })).toBe('/tours/5');
    expect(tourPath({ id: 5, contentLanguage: 'en' })).toBe('/en/tours/5');
    expect(bookingPath({ id: 5, contentLanguage: 'fa' })).toBe('/tours/5/book');
    expect(bookingPath({ id: 5, contentLanguage: 'en' })).toBe(
      '/en/tours/5/book',
    );
  });
});

// Plain fixtures: the service reads only these fields.
type Row = Record<string, unknown> & { id?: number };
type Rows = {
  attributions?: Row[];
  offers?: Row[];
  partners?: Row[];
  listed?: boolean;
};

function harness(rows: Rows = {}) {
  const created: Record<string, unknown>[] = [];
  const em = {
    fork: jest.fn(() => em),
    findOne: jest.fn(async (entity, where: Record<string, unknown>) => {
      if (entity === PartnerAttributionEntity) {
        return rows.attributions?.find((a) => a.key === where.key) ?? null;
      }
      if (entity === PartnerEntity) {
        return (
          rows.partners?.find(
            (p) => p.id === where.id && p.status === where.status,
          ) ?? null
        );
      }
      if (entity === PartnerOfferEntity) {
        // The claim's listed-offer read is `$and: [listedOfferWhere(), {id}]`;
        // whether the offer is listed is `rows.listed`.
        if ('$and' in where) {
          const [, byId] = where.$and as { id: number }[];
          return rows.listed === false
            ? null
            : rows.offers?.find((o) => o.id === byId.id) ?? null;
        }
        if ('tour' in where) {
          return (
            rows.offers?.find(
              (o) =>
                (o.tour as { id: number }).id === where.tour &&
                o.status === where.status,
            ) ?? null
          );
        }
        return rows.offers?.find((o) => o.id === where.id) ?? null;
      }
      return null;
    }),
    create: jest.fn((_entity, data) => {
      created.push(data);
      return data;
    }),
    persistAndFlush: jest.fn(),
  };
  const config = {
    get: jest.fn((name: string) =>
      name === 'PARTNER_ATTRIBUTION_SECRET' ? SECRET : 'test',
    ),
  };
  const service = new PartnerAttributionService(em as never, config as never);
  return { service, em, created };
}

const approved = { id: 3, status: PartnerStatus.APPROVED };
const suspended = { id: 3, status: PartnerStatus.SUSPENDED };
const tourA = { id: 11, contentLanguage: 'en' as const };
const tourB = { id: 12, contentLanguage: 'fa' as const };
const openA = {
  id: 7,
  tour: tourA,
  status: PartnerOfferStatus.OPEN,
  commissionBasisPoints: 500,
};
const openB = {
  id: 8,
  tour: tourB,
  status: PartnerOfferStatus.OPEN,
  commissionBasisPoints: 1250,
};

describe('PartnerAttributionService.claim', () => {
  const now = new Date(NOW * 1000);

  it('records a valid hand-off for the window and sends the traveler to its booking step', async () => {
    const { service, created } = harness({
      partners: [approved],
      offers: [openA],
    });
    const outcome = await service.claim(
      service.issueToken(3, 7, now),
      undefined,
      now,
    );
    expect(outcome.path).toBe('/en/tours/11/book');
    expect(outcome.attribution?.maxAgeMs).toBe(10 * 24 * 3600_000);
    expect(created).toHaveLength(1);
    expect(created[0]).toMatchObject({
      partner: approved,
      offer: openA,
      tour: tourA,
      claimedAt: now,
      expiresAt: new Date(now.getTime() + ATTRIBUTION_WINDOW_MS),
      previous: null,
    });
    expect(created[0].key).toBe(outcome.attribution?.key);
  });

  it('links the claim the incoming cookie names, and only a known one', async () => {
    const prior = { id: 40, key: KEY };
    const { service, created } = harness({
      partners: [approved],
      offers: [openA],
      attributions: [prior],
    });
    const token = service.issueToken(3, 7, now);
    await service.claim(token, KEY, now);
    await service.claim(token, OTHER_KEY, now);
    expect(created[0].previous).toBe(prior);
    expect(created[1].previous).toBeNull();
  });

  it('records nothing for a suspended partner, whose listed tour is still bookable', async () => {
    const { service, created } = harness({
      partners: [suspended],
      offers: [openA],
    });
    const outcome = await service.claim(
      service.issueToken(3, 7, now),
      undefined,
      now,
    );
    expect(outcome).toEqual({ path: '/en/tours/11/book' });
    expect(created).toHaveLength(0);
  });

  it('records nothing for an unlisted offer and sends the traveler to the tour page', async () => {
    const { service, created } = harness({
      partners: [approved],
      offers: [openA],
      listed: false,
    });
    const outcome = await service.claim(
      service.issueToken(3, 7, now),
      undefined,
      now,
    );
    expect(outcome).toEqual({ path: '/en/tours/11' });
    expect(created).toHaveLength(0);
  });

  it('sends an expired token to its booking step and a forged one to the homepage', async () => {
    const { service, created } = harness({
      partners: [approved],
      offers: [openA],
    });
    const old = service.issueToken(3, 7, new Date((NOW - 90_000) * 1000));
    expect(await service.claim(old, undefined, now)).toEqual({
      path: '/en/tours/11/book',
    });
    expect(await service.claim(`${old}x`, undefined, now)).toEqual({
      path: '/',
    });
    expect(await service.claim('nonsense', undefined, now)).toEqual({
      path: '/',
    });
    expect(created).toHaveLength(0);
  });
});

describe('PartnerAttributionService.resolveForOrder', () => {
  const claimedAt = new Date('2026-11-01T10:00:00Z');
  const expiresAt = new Date(claimedAt.getTime() + ATTRIBUTION_WINDOW_MS);
  const attribution = (partner: Row) => ({
    key: KEY,
    partner,
    claimedAt,
    expiresAt,
  });

  it('credits the partner at the ordered tour’s own open rate', async () => {
    const { service } = harness({
      attributions: [attribution(approved)],
      offers: [openA, openB],
    });
    // Handed off on tour A, ordering sibling tour B: B's offer and rate.
    expect(
      await service.resolveForOrder({
        attributionId: KEY,
        tourId: 12,
        at: claimedAt,
      }),
    ).toEqual({
      attributionId: KEY,
      partnerId: 3,
      offerId: 8,
      commissionBasisPoints: 1250,
    });
  });

  it('stops at the end of the window', async () => {
    const { service } = harness({
      attributions: [attribution(approved)],
      offers: [openA],
    });
    const at = (ms: number) =>
      service.resolveForOrder({
        attributionId: KEY,
        tourId: 11,
        at: new Date(ms),
      });
    expect(await at(expiresAt.getTime() - 1)).not.toBeNull();
    expect(await at(expiresAt.getTime())).toBeNull();
  });

  it('credits nobody once the partner is suspended', async () => {
    const { service } = harness({
      attributions: [attribution(suspended)],
      offers: [openA],
    });
    expect(
      await service.resolveForOrder({
        attributionId: KEY,
        tourId: 11,
        at: claimedAt,
      }),
    ).toBeNull();
  });

  it('credits nobody for a tour whose offer is closed or missing', async () => {
    const { service } = harness({
      attributions: [attribution(approved)],
      offers: [{ ...openA, status: PartnerOfferStatus.CLOSED }],
    });
    for (const tourId of [11, 99]) {
      expect(
        await service.resolveForOrder({
          attributionId: KEY,
          tourId,
          at: claimedAt,
        }),
      ).toBeNull();
    }
  });

  it('returns null for an unknown or malformed id', async () => {
    const { service } = harness({ offers: [openA] });
    for (const attributionId of [OTHER_KEY, 'bogus', undefined, null]) {
      expect(
        await service.resolveForOrder({
          attributionId,
          tourId: 11,
          at: claimedAt,
        }),
      ).toBeNull();
    }
  });
});

describe('startup secret', () => {
  const config = (values: Record<string, string | undefined>) => ({
    get: (name: string) => values[name],
  });

  it('refuses to construct in production without a usable secret', () => {
    for (const secret of [undefined, 'short']) {
      expect(
        () =>
          new PartnerAttributionService(
            {} as never,
            config({
              NODE_ENV: 'production',
              PARTNER_ATTRIBUTION_SECRET: secret,
            }) as never,
          ),
      ).toThrow(/PARTNER_ATTRIBUTION_SECRET/);
    }
  });

  it('falls back to a per-process secret outside production', () => {
    expect(
      () =>
        new PartnerAttributionService(
          {} as never,
          config({ NODE_ENV: 'development' }) as never,
        ),
    ).not.toThrow();
  });
});

describe('PartnerAttributionService.introducerFor', () => {
  const claimedAt = new Date('2026-11-01T10:00:00Z');
  const expiresAt = new Date(claimedAt.getTime() + ATTRIBUTION_WINDOW_MS);
  const partner = {
    ...approved,
    displayName: 'Sara Travels',
    slug: 'sara',
  };
  const attribution = (overrides: Row = {}) => ({
    key: KEY,
    partner,
    tour: tourA,
    claimedAt,
    expiresAt,
    ...overrides,
  });
  const ask = (
    service: PartnerAttributionService,
    input: Partial<Parameters<PartnerAttributionService['introducerFor']>[0]>,
  ) =>
    service.introducerFor({
      attributionId: KEY,
      tourId: 11,
      at: claimedAt,
      ...input,
    });

  it('names the partner for the tour the claim was made on', async () => {
    const { service } = harness({ attributions: [attribution()] });
    expect(await ask(service, {})).toEqual({
      displayName: 'Sara Travels',
      slug: 'sara',
    });
  });

  it('names nobody for another tour, even one the claim would credit', async () => {
    const { service } = harness({ attributions: [attribution()] });
    expect(await ask(service, { tourId: 12 })).toBeNull();
  });

  it('names nobody after the window, for a suspended partner or a deleted tour', async () => {
    const expired = harness({ attributions: [attribution()] });
    expect(await ask(expired.service, { at: expiresAt })).toBeNull();
    const suspendedRow = harness({
      attributions: [attribution({ partner: { ...partner, ...suspended } })],
    });
    expect(await ask(suspendedRow.service, {})).toBeNull();
    const deleted = harness({ attributions: [attribution({ tour: null })] });
    expect(await ask(deleted.service, {})).toBeNull();
  });

  it('names nobody for an unknown or malformed id', async () => {
    const { service } = harness({ attributions: [attribution()] });
    for (const attributionId of [OTHER_KEY, 'bogus', undefined, null]) {
      expect(await ask(service, { attributionId })).toBeNull();
    }
  });
});
