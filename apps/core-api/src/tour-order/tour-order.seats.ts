import type { EntityManager } from '@mikro-orm/core';

/**
 * The seats orders currently hold per tour. A plain read of the order table so
 * the tour module can show remaining seats on the agency's list without
 * depending on the tour-order module (the arrangement
 * `TourService.partnerOffersFor` uses for offers).
 *
 * A caller that decides on the answer must hold the tour row's write lock in
 * the same transaction (pass that `em`); every writer of `held_seats` takes it
 * first, so the sum cannot change underneath the decision.
 */
export async function heldSeatsByTour(
  em: EntityManager,
  tourIds: number[],
): Promise<Map<number, number>> {
  if (!tourIds.length) return new Map();
  const rows = await em
    .getConnection()
    .execute<{ tour_id: number; held: string }[]>(
      `select tour_id, sum(held_seats) as held
       from tour_order_entity
      where held_seats > 0 and tour_id in (${tourIds.map(() => '?').join(',')})
      group by tour_id`,
      tourIds,
      'all',
      em.getTransactionContext(),
    );
  return new Map(rows.map((row) => [Number(row.tour_id), Number(row.held)]));
}

export async function heldSeatsForTour(
  em: EntityManager,
  tourId: number,
): Promise<number> {
  return (await heldSeatsByTour(em, [tourId])).get(tourId) ?? 0;
}
