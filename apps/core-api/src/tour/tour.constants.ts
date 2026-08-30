export enum TourCapacityStatus {
  AVAILABLE = 'available',
  FILLED = 'filled',
  /** Explicit "نامشخص" — never guessed (Invariant 4). */
  UNKNOWN = 'unknown',
}

/**
 * Presence of the tour in its source channel, driven by crawl change
 * detection. A tour missing from a complete crawl is only *candidate*
 * removed for a grace window before being marked removed — a fetch hiccup
 * must never delete an agency's live tour.
 */
export enum TourSourceStatus {
  ACTIVE = 'active',
  CANDIDATE_REMOVED = 'candidate_removed',
  REMOVED = 'removed',
}

/**
 * Whether the tour's free-text `destination` could be mapped onto a structured
 * location (docs/engine/tour-destination-resolution.md §3). Mirrors
 * `LocationResolutionStatus`, stored so a review queue can find the tours that
 * need a human — an unresolved destination is an explicit unknown, never a
 * guessed city.
 */
export enum TourLocationResolution {
  /** Not attempted yet (pre-dating resolution, or no destination text). */
  PENDING = 'pending',
  RESOLVED = 'resolved',
  /** Matched 2+ real places — see `destinationResolutionCandidates`. */
  AMBIGUOUS = 'ambiguous',
  UNMATCHED = 'unmatched',
}

/** Price basis as published by the source. */
export enum TourPriceBasis {
  PER_PERSON = 'per_person',
  PER_ROOM = 'per_room',
  TOTAL = 'total',
  UNKNOWN = 'unknown',
}

// --- photos on a hand-entered tour (E4-4) ----------------------------------

/**
 * Storage folder for tour photos an agency uploads. Objects are keyed
 * `tours/agency-{id}/{uuid}.{ext}` so a file can be traced to its owner — and
 * so a delete can be *proved* to stay inside the caller's own folder — without
 * a database lookup.
 */
export const TOUR_IMAGE_FOLDER = 'tours';

/**
 * Deliberately looser than the publish path's rules: these images are served
 * by our own listing, not fetched by Meta, so WebP is fine and the size budget
 * is a page-weight decision rather than a platform one.
 */
export const TOUR_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export const TOUR_IMAGE_MAX_BYTES = 5 * 1024 * 1024;

/** The public detail page shows a gallery; six is past the point of diminishing returns. */
export const TOUR_IMAGE_MAX_COUNT = 6;

// --- crawl change history (E1-13) ------------------------------------------

/**
 * One meaningful thing a crawl run did to one tour.
 *
 * Deliberately *not* one row per observation: a tour seen unchanged on every
 * scheduled run says nothing an operator can act on, and recording it would
 * turn a diagnostic history into a second raw crawl log. `sourceSeenAt` on the
 * tour already answers freshness.
 *
 * The three lifecycle kinds mirror {@link TourSourceStatus} transitions rather
 * than its values, because the current value cannot prove which run produced
 * it (docs/engine/e1-extraction-engine.md §4).
 */
export enum TourChangeKind {
  /** First time this run persisted the tour. */
  CREATED = 'created',
  /** Extracted content actually differed from what was stored. */
  UPDATED = 'updated',
  /** active → candidate_removed: one complete run did not see it. */
  MISSING_ONCE = 'missing_once',
  /** candidate_removed → removed: a second consecutive complete run missed it. */
  REMOVED = 'removed',
  /** Seen again after being missing or removed, and restored to active. */
  REACTIVATED = 'reactivated',
}
