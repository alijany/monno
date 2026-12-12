import { raw } from '@mikro-orm/core';
import { remainingSeats } from 'src/tour-order/tour-order.constants';
import type { HeldSeats } from 'src/tour-order/tour-order.seats';
import type { TourDepartureEntity } from './tour-departure.entity';
import type { TourVariantEntity } from './tour-variant.entity';
import { TourSourceStatus } from './tour.constants';
import { upcomingDepartures } from './tour.departure';
import type { TourEntity } from './tour.entity';
import { startOfToday } from './tour.visibility';

/**
 * Whether a tour can still be sold
 * (docs/engine/tour-variants-and-pricing.md §11). Capacity is stated on the
 * departure date and, as a plain switch, on a hotel option; the tour's own
 * answer is always worked out from those, never stored. The rule is here once
 * as a predicate and once as SQL, and the two must change together.
 */

/** Public pages state a count only this low; above it there is nothing to say. */
export const PUBLIC_SEATS_LEFT_MAX = 5;

type DepartureCapacity = Pick<
  TourDepartureEntity,
  'id' | 'soldOut' | 'seatCapacity'
>;

/** Seats left on a date, or null when the agency entered no count. */
export function departureSeatsLeft(
  departure: DepartureCapacity,
  held: HeldSeats,
): number | null {
  return remainingSeats(departure.seatCapacity, held.get(departure.id) ?? 0);
}

/** Stated full, or every counted seat is held. */
export function isDepartureSoldOut(
  departure: DepartureCapacity,
  held: HeldSeats,
): boolean {
  return departure.soldOut || departureSeatsLeft(departure, held) === 0;
}

/** The hotel options a tour currently offers. */
export function activeVariants(tour: TourEntity): TourVariantEntity[] {
  return tour.variants
    .getItems()
    .filter((variant) => variant.sourceStatus === TourSourceStatus.ACTIVE);
}

/**
 * Nothing left to book: every upcoming date is sold out, or every hotel option
 * is. `tour.departures` and `tour.variants` must be loaded. A tour with no
 * upcoming date has departed, which is another answer
 * (`tourListingBlocker`), so it is not called sold out.
 */
export function isTourSoldOut(tour: TourEntity, held: HeldSeats): boolean {
  const dates = upcomingDepartures(tour.departures.getItems());
  const options = activeVariants(tour);
  return (
    (dates.length > 0 && dates.every((row) => isDepartureSoldOut(row, held))) ||
    (options.length > 0 && options.every((option) => option.soldOut))
  );
}

/** {@link isTourSoldOut} as SQL, for the tour under `alias`. */
function tourSoldOutSql(alias: string): string {
  const upcoming = `d.tour_id = ${alias}.id
    and d.source_status = '${TourSourceStatus.ACTIVE}'
    and (d.departure_date is null
      or d.departure_date >= '${startOfToday().toISOString()}')`;
  const option = `v.tour_id = ${alias}.id
    and v.source_status = '${TourSourceStatus.ACTIVE}'`;
  return `(
    (exists (select 1 from tour_departure_entity d where ${upcoming})
      and not exists (select 1 from tour_departure_entity d where ${upcoming}
        and not d.sold_out
        and (d.seat_capacity is null or d.seat_capacity > (
          select coalesce(sum(o.held_seats), 0) from tour_order_entity o
           where o.departure_id = d.id))))
    or (exists (select 1 from tour_variant_entity v where ${option})
      and not exists (select 1 from tour_variant_entity v where ${option}
        and not v.sold_out))
  )`;
}

/** Filter on the tour being queried. */
export function soldOutWhere(soldOut: boolean): Record<string, unknown> {
  return { [raw((alias) => tourSoldOutSql(alias))]: soldOut };
}

/** Sold-out tours last. */
export function soldOutLast(): Record<string, 'ASC'> {
  return {
    [raw((alias) => `case when ${tourSoldOutSql(alias)} then 1 else 0 end`)]:
      'ASC',
  };
}
