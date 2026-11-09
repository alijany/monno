import { AgencyChannelType } from 'src/agency/agency.constants';
import { TourEntity } from './tour.entity';
import { mayAssertAvailability, tourFreshnessOf } from './tour.freshness';

describe('tourFreshnessOf', () => {
  const seen = new Date('2026-11-09T06:00:00Z');
  const due = new Date('2026-11-09T18:00:00Z');

  function crawled(over: Partial<TourEntity> = {}): TourEntity {
    return {
      channel: AgencyChannelType.WEBSITE,
      sourceSeenAt: seen,
      sourceFreshUntil: due,
      updated_at: new Date('2026-11-09T07:00:00Z'),
      ...over,
    } as TourEntity;
  }

  it.each([
    ['before the deadline', '2026-11-09T17:59:59Z', 'current'],
    ['at the deadline', '2026-11-09T18:00:00Z', 'stale'],
    ['after the deadline', '2026-11-10T00:00:00Z', 'stale'],
  ])('is %s %s', (_label, now, state) => {
    expect(tourFreshnessOf(crawled(), new Date(now))).toEqual({
      basis: 'source',
      state,
      lastObservedAt: seen.toISOString(),
      confirmBy: due.toISOString(),
    });
  });

  it('is unknown, never current, without a frozen deadline', () => {
    const freshness = tourFreshnessOf(
      crawled({ sourceFreshUntil: undefined }),
      seen,
    );

    expect(freshness).toMatchObject({ basis: 'source', state: 'unknown' });
    expect(mayAssertAvailability(freshness)).toBe(false);
  });

  it('reports a hand-entered tour by its edit time, with no observation', () => {
    const freshness = tourFreshnessOf(
      crawled({ channel: AgencyChannelType.MANUAL }),
      new Date('2027-01-01T00:00:00Z'),
    );

    expect(freshness).toEqual({
      basis: 'agency',
      updatedAt: '2026-11-09T07:00:00.000Z',
    });
    expect(mayAssertAvailability(freshness)).toBe(true);
  });

  it('withholds a current-availability claim once stale', () => {
    expect(
      mayAssertAvailability(tourFreshnessOf(crawled(), new Date(due))),
    ).toBe(false);
    expect(
      mayAssertAvailability(
        tourFreshnessOf(crawled(), new Date('2026-11-09T12:00:00Z')),
      ),
    ).toBe(true);
  });
});
