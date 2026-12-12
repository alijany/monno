import { TourDepartureEntity } from './tour-departure.entity';
import { TourSourceStatus } from './tour.constants';
import { isUpcomingDeparture } from './tour.visibility';

type DepartureRow = Pick<
  TourDepartureEntity,
  | 'departureDate'
  | 'returnDate'
  | 'departureDateRaw'
  | 'returnDateRaw'
  | 'sourceStatus'
>;

/**
 * The departures a traveler can still take, soonest first; a tour that
 * announces no date has its one undated row here.
 */
export function upcomingDepartures<T extends DepartureRow>(rows: T[]): T[] {
  return byDate(rows.filter((row) => isUpcomingDeparture(row)));
}

/**
 * The tour's own dates, derived from its departure rows: the earliest active
 * departure today or later, else the latest one — an active one while any
 * is. Every date key is present so assigning it also clears what the chosen
 * departure does not state. Undefined for a tour with no rows.
 */
export function nextDepartureDates(rows: DepartureRow[]) {
  const active = rows.filter(
    (row) => row.sourceStatus === TourSourceStatus.ACTIVE,
  );
  const next =
    upcomingDepartures(rows)[0] ?? byDate(active.length ? active : rows).at(-1);
  if (!next) return undefined;
  return {
    departureDate: next.departureDate ?? undefined,
    returnDate: next.returnDate ?? undefined,
    departureDateRaw: next.departureDateRaw ?? undefined,
    returnDateRaw: next.returnDateRaw ?? undefined,
  };
}

/** Soonest first, an unannounced date last. */
function byDate<T extends DepartureRow>(rows: T[]): T[] {
  return [...rows].sort(
    (a, b) =>
      (a.departureDate?.getTime() ?? Infinity) -
        (b.departureDate?.getTime() ?? Infinity) || 0,
  );
}
