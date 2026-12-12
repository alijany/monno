import { AgencyStatus } from 'src/agency/agency.constants';
import { TourSourceStatus } from './tour.constants';
import { TourEntity } from './tour.entity';

/**
 * The public-listing rules (docs/engine/e7-public-site.md §2), in the two forms
 * the system needs them: a **query** — what the public listing selects — and a
 * **predicate** — why one particular tour of an agency's own is or isn't out
 * there (E4-4).
 *
 * They are two expressions of one rule, so they live in one file and must be
 * changed together. Same arrangement as `linkBlocker()` mirroring the
 * crawl-target link gate (docs/engine/e4-agency-shell.md §2.6): without it the
 * agency's own panel would promise a listing the public query doesn't produce,
 * which is exactly the class of bug an agency discovers days later.
 */

/**
 * Source states that still count as *present at the source*. A tour missing
 * from one complete crawl is `candidate_removed`, not gone: one miss is a
 * question, not an answer, and hiding live inventory on it would cost the
 * agency real bookings. Only a second consecutive complete miss (`removed`)
 * takes the tour off the public site — see `tour.sink.ts`.
 */
export const SOURCE_PRESENT_STATUSES = [
  TourSourceStatus.ACTIVE,
  TourSourceStatus.CANDIDATE_REMOVED,
];

/**
 * Why a tour is not listed publicly, as far as the *tour* is concerned. The
 * owning agency's status is deliberately not folded in: that is one fact about
 * the whole account, stated once, and repeating it on every tour would bury the
 * per-tour reasons underneath it.
 */
export type TourListingBlocker = 'departed' | 'source-removed';

/** Midnight today — a tour departing later today is still bookable. */
export function startOfToday(): Date {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return today;
}

/**
 * A departure a traveler can still take: on the source and not yet past. An
 * unannounced date is not "past": such a tour stays listed rather than being
 * inferred into the past (Invariant 4).
 */
export function isUpcomingDeparture(departure: {
  sourceStatus: TourSourceStatus;
  departureDate?: Date | null;
}): boolean {
  return (
    departure.sourceStatus === TourSourceStatus.ACTIVE &&
    (!departure.departureDate || departure.departureDate >= startOfToday())
  );
}

/** {@link isUpcomingDeparture} as a condition on a departure row. */
function upcomingDepartureWhere(): Record<string, unknown> {
  return {
    sourceStatus: TourSourceStatus.ACTIVE,
    $or: [{ departureDate: null }, { departureDate: { $gte: startOfToday() } }],
  };
}

/** "The tour departs within this range": one of its active dates does. */
export function departsWithin(range: {
  $gte: Date;
  $lte?: Date;
}): Record<string, unknown> {
  return {
    departures: {
      $some: { sourceStatus: TourSourceStatus.ACTIVE, departureDate: range },
    },
  };
}

/** Not departed: some departure can still be taken. */
export function notDepartedWhere(): Record<string, unknown> {
  return { departures: { $some: upcomingDepartureWhere() } };
}

/** The exact complement of {@link notDepartedWhere}. */
export function departedWhere(): Record<string, unknown> {
  return { departures: { $none: upcomingDepartureWhere() } };
}

/**
 * Query form. The `$and` array is returned open so date filters can be added
 * to it — several conditions constrain `departureDate`, and sibling keys would
 * overwrite each other.
 */
export function publicVisibilityWhere(): {
  sourceStatus: { $in: TourSourceStatus[] };
  agency: { status: AgencyStatus };
  $and: Record<string, unknown>[];
} {
  return {
    sourceStatus: { $in: SOURCE_PRESENT_STATUSES },
    agency: { status: AgencyStatus.ACTIVE },
    $and: [notDepartedWhere()],
  };
}

/**
 * Predicate form. `null` means nothing about the tour itself blocks listing.
 * The tour's `departures` must be loaded.
 */
export function tourListingBlocker(
  tour: TourEntity,
): TourListingBlocker | null {
  if (tour.sourceStatus === TourSourceStatus.REMOVED) return 'source-removed';
  return tour.departures.getItems().some(isUpcomingDeparture)
    ? null
    : 'departed';
}
