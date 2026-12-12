import type { EntityManager } from '@mikro-orm/core';

/** Seats orders currently hold, by departure id; absent means none. */
export type HeldSeats = ReadonlyMap<number, number>;

/**
 * The seats orders currently hold per departure. A plain read of the order
 * table so the tour module can show remaining seats without depending on the
 * tour-order module (the arrangement `TourService.partnerOffersFor` uses for
 * offers).
 *
 * A caller that decides on the answer must hold the tour row's write lock in
 * the same transaction (pass that `em`); every writer of `held_seats` takes it
 * first, so the sum cannot change underneath the decision.
 */
export async function heldSeatsByDeparture(
  em: EntityManager,
  departureIds: number[],
): Promise<HeldSeats> {
  if (!departureIds.length) return new Map();
  const rows = await em.getConnection().execute<{ id: number; held: string }[]>(
    `select departure_id as id, sum(held_seats) as held
       from tour_order_entity
      where held_seats > 0
        and departure_id in (${departureIds.map(() => '?').join(',')})
      group by departure_id`,
    departureIds,
    'all',
    em.getTransactionContext(),
  );
  return new Map(rows.map((row) => [Number(row.id), Number(row.held)]));
}

/** The same for every departure of `tours`, whose `departures` are loaded. */
export function heldSeatsOfTours(
  em: EntityManager,
  tours: { departures: { getItems(): { id: number }[] } }[],
): Promise<HeldSeats> {
  return heldSeatsByDeparture(
    em,
    tours.flatMap((tour) => tour.departures.getItems().map((row) => row.id)),
  );
}
