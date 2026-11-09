import { AgencyChannelType } from 'src/agency/agency.constants';
import { TourEntity } from './tour.entity';

/**
 * Whether a crawled tour's facts are still within their expected refresh
 * (docs/engine/e1-extraction-engine.md §Source coverage and tour freshness).
 *
 * - `current` — observed in its source, and the frozen deadline has not passed.
 * - `stale` — the deadline passed with no newer observation of this tour.
 * - `unknown` — observed, but no enabled schedule set a deadline.
 *
 * Neither `stale` nor `unknown` says anything about removal or capacity: those
 * stay their own facts, and nothing here edits them.
 */
export type TourSourceFreshnessState = 'current' | 'stale' | 'unknown';

/**
 * What a reader may know about how current a tour's facts are. One shape for
 * the agency and public reads, so the two surfaces cannot disagree.
 */
export type TourFreshness =
  | {
      /** Read from the agency's own source by the crawler. */
      basis: 'source';
      state: TourSourceFreshnessState;
      /** This tour's own last observation — never another tour's, never a run's. */
      lastObservedAt: string;
      /** When that observation became, or becomes, overdue. */
      confirmBy?: string;
    }
  | {
      /**
       * Entered by the agency. There is no source observation to age; its
       * capacity confirmation is reported beside it as its own fact.
       */
      basis: 'agency';
      updatedAt: string;
    };

export function tourFreshnessOf(
  tour: TourEntity,
  now = new Date(),
): TourFreshness {
  if (tour.channel === AgencyChannelType.MANUAL) {
    return { basis: 'agency', updatedAt: tour.updated_at.toISOString() };
  }
  const due = tour.sourceFreshUntil;
  return {
    basis: 'source',
    state: !due ? 'unknown' : now < due ? 'current' : 'stale',
    lastObservedAt: tour.sourceSeenAt.toISOString(),
    confirmBy: due?.toISOString(),
  };
}

/**
 * Whether a reader may be told, as a current fact, that this tour can be
 * booked: never on facts that are overdue or of unknown age. A sold-out or
 * unknown capacity is not an availability claim and is unaffected.
 */
export function mayAssertAvailability(freshness: TourFreshness): boolean {
  return freshness.basis === 'agency' || freshness.state === 'current';
}
