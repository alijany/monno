import { TourDepartureEntity } from './tour-departure.entity';
import { TourCapacityStatus, TourSourceStatus } from './tour.constants';
import { isUpcomingDeparture } from './tour.visibility';

type DepartureRow = Pick<
  TourDepartureEntity,
  | 'departureDate'
  | 'returnDate'
  | 'departureDateRaw'
  | 'returnDateRaw'
  | 'sourceStatus'
>;

/** The departures a traveler can still take, soonest first. */
export function upcomingDepartures<T extends DepartureRow>(rows: T[]): T[] {
  return byDate(rows.filter((row) => isUpcomingDeparture(row)));
}

/** The departures a traveler can choose when booking, soonest first. */
export function bookableDepartures<
  T extends DepartureRow & Pick<TourDepartureEntity, 'capacityStatus'>,
>(rows: T[]): T[] {
  return upcomingDepartures(rows).filter(
    (row) => row.capacityStatus !== TourCapacityStatus.FILLED,
  );
}

/**
 * The tour's own dates, derived from its departure rows: the earliest active
 * departure today or later, else the latest one — an active one while any
 * is. Every date key is present so assigning it also clears what the chosen
 * departure does not state. Undefined for a tour with no rows, which keeps
 * its own dates.
 */
export function nextDepartureDates(rows: DepartureRow[]) {
  const active = rows.filter(
    (row) => row.sourceStatus === TourSourceStatus.ACTIVE,
  );
  const next =
    upcomingDepartures(rows)[0] ?? byDate(active.length ? active : rows).at(-1);
  if (!next) return undefined;
  return {
    departureDate: next.departureDate,
    returnDate: next.returnDate ?? undefined,
    departureDateRaw: next.departureDateRaw ?? undefined,
    returnDateRaw: next.returnDateRaw ?? undefined,
  };
}

function byDate<T extends DepartureRow>(rows: T[]): T[] {
  return [...rows].sort(
    (a, b) => a.departureDate.getTime() - b.departureDate.getTime(),
  );
}
