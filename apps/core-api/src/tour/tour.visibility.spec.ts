import { AgencyStatus } from 'src/agency/agency.constants';
import { TourSourceStatus } from './tour.constants';
import { TourEntity } from './tour.entity';
import { nextDepartureDates, upcomingDepartures } from './tour.departure';
import { publicVisibilityWhere, tourListingBlocker } from './tour.visibility';

/**
 * The grace period only exists if both halves of the rule agree on it: the
 * public query must still *select* a tour missing from one crawl, and the
 * agency's own card must not tell them it was pulled. A file that disagreed
 * with itself is the bug this suite exists to catch.
 */
describe('tour visibility across the removal lifecycle', () => {
  const tour = (
    sourceStatus: TourSourceStatus,
    departureDate?: Date,
    departures: ReturnType<typeof departure>[] = [
      {
        departureDate,
        sourceStatus: TourSourceStatus.ACTIVE,
        returnDateRaw: '',
      },
    ],
  ) =>
    ({
      sourceStatus,
      departureDate,
      departures: { getItems: () => departures },
    } as unknown as TourEntity);

  const daysFromNow = (days: number) => {
    const date = new Date();
    date.setDate(date.getDate() + days);
    return date;
  };
  const yesterday = () => daysFromNow(-1);

  const departure = (
    days: number,
    sourceStatus = TourSourceStatus.ACTIVE,
    returnDateRaw?: string,
  ) => ({ departureDate: daysFromNow(days), sourceStatus, returnDateRaw });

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

  it('lists a multi-date tour until its last active departure passes', () => {
    const listed = tour(TourSourceStatus.ACTIVE, yesterday(), [
      departure(-1),
      departure(7),
    ]);
    expect(tourListingBlocker(listed)).toBeNull();

    const over = tour(TourSourceStatus.ACTIVE, yesterday(), [
      departure(-8),
      departure(-1),
      departure(7, TourSourceStatus.REMOVED),
    ]);
    expect(tourListingBlocker(over)).toBe('departed');
  });

  it('lists a tour that announces no date', () => {
    const undated = tour(TourSourceStatus.ACTIVE, undefined);
    expect(tourListingBlocker(undated)).toBeNull();
    expect(upcomingDepartures(undated.departures.getItems())).toHaveLength(1);
  });

  it('judges rows, not the tour date', () => {
    // A stored future date cannot keep a tour whose every date was dropped.
    const dropped = tour(TourSourceStatus.ACTIVE, daysFromNow(7), [
      departure(7, TourSourceStatus.REMOVED),
    ]);
    expect(tourListingBlocker(dropped)).toBe('departed');
  });

  it('derives the next departure, else the latest one', () => {
    const rows = [
      departure(14, TourSourceStatus.ACTIVE, 'second'),
      departure(-1),
      departure(3, TourSourceStatus.REMOVED),
      departure(7),
    ];
    expect(upcomingDepartures(rows)).toEqual([rows[3], rows[0]]);
    expect(nextDepartureDates(rows)).toEqual({
      departureDate: rows[3].departureDate,
      returnDate: undefined,
      departureDateRaw: undefined,
      returnDateRaw: undefined,
    });

    const past = [
      departure(-8),
      departure(-1),
      departure(5, TourSourceStatus.REMOVED),
    ];
    expect(nextDepartureDates(past)?.departureDate).toBe(past[1].departureDate);
    expect(nextDepartureDates([])).toBeUndefined();
  });
});
