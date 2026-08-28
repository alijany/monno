import { AgencyStatus } from 'src/agency/agency.constants';
import { TourSourceStatus } from './tour.constants';
import { TourEntity } from './tour.entity';
import { publicVisibilityWhere, tourListingBlocker } from './tour.visibility';

/**
 * The grace period only exists if both halves of the rule agree on it: the
 * public query must still *select* a tour missing from one crawl, and the
 * agency's own card must not tell them it was pulled. A file that disagreed
 * with itself is the bug this suite exists to catch.
 */
describe('tour visibility across the removal lifecycle', () => {
  const tour = (sourceStatus: TourSourceStatus, departureDate?: Date) =>
    ({ sourceStatus, departureDate } as TourEntity);

  const yesterday = () => {
    const date = new Date();
    date.setDate(date.getDate() - 1);
    return date;
  };

  it('selects source-present tours only, agency active, not departed', () => {
    const where = publicVisibilityWhere();

    expect(where.sourceStatus.$in).toEqual([
      TourSourceStatus.ACTIVE,
      TourSourceStatus.CANDIDATE_REMOVED,
    ]);
    expect(where.sourceStatus.$in).not.toContain(TourSourceStatus.REMOVED);
    expect(where.agency).toEqual({ status: AgencyStatus.ACTIVE });
  });

  it('does not block a tour missing from a single complete crawl', () => {
    expect(tourListingBlocker(tour(TourSourceStatus.ACTIVE))).toBeNull();
    expect(
      tourListingBlocker(tour(TourSourceStatus.CANDIDATE_REMOVED)),
    ).toBeNull();
  });

  it('blocks only a confirmed removal', () => {
    expect(tourListingBlocker(tour(TourSourceStatus.REMOVED))).toBe(
      'source-removed',
    );
  });

  it('still reports a departed tour whatever its source status', () => {
    expect(
      tourListingBlocker(tour(TourSourceStatus.CANDIDATE_REMOVED, yesterday())),
    ).toBe('departed');
  });
});
