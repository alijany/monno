import type { EntityManager } from '@mikro-orm/core';

export interface HeldSeats {
  byTour: Map<number, number>;
  byDeparture: Map<number, number>;
}

/**
 * The seats orders currently hold, per tour or per departure. A plain read of
 * the order table so the tour module can show remaining seats on the agency's
 * list without depending on the tour-order module (the arrangement
 * `TourService.partnerOffersFor` uses for offers).
 *
 * A caller that decides on the answer must hold the tour row's write lock in
 * the same transaction (pass that `em`); every writer of `held_seats` takes it
 * first, so the sum cannot change underneath the decision.
 */
async function heldSeats(
  em: EntityManager,
  column: 'tour_id' | 'departure_id',
  ids: number[],
): Promise<Map<number, number>> {
  if (!ids.length) return new Map();
  const rows = await em.getConnection().execute<{ id: number; held: string }[]>(
    `select ${column} as id, sum(held_seats) as held
       from tour_order_entity
      where held_seats > 0 and ${column} in (${ids.map(() => '?').join(',')})
      group by ${column}`,
    ids,
    'all',
    em.getTransactionContext(),
  );
  return new Map(rows.map((row) => [Number(row.id), Number(row.held)]));
}

export function heldSeatsByTour(em: EntityManager, tourIds: number[]) {
  return heldSeats(em, 'tour_id', tourIds);
}

export function heldSeatsByDeparture(
  em: EntityManager,
  departureIds: number[],
) {
  return heldSeats(em, 'departure_id', departureIds);
}

export async function heldSeatsForTour(
  em: EntityManager,
  tourId: number,
): Promise<number> {
  return (await heldSeatsByTour(em, [tourId])).get(tourId) ?? 0;
}

export async function heldSeatsForDeparture(
  em: EntityManager,
  departureId: number,
): Promise<number> {
  return (await heldSeatsByDeparture(em, [departureId])).get(departureId) ?? 0;
}
