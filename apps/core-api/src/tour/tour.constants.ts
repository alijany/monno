/**
 * What a source says about capacity, in the recipes' own vocabulary. Never
 * stored: the sink turns it into a sold-out flag (`tour.availability.ts`).
 */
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

// --- crawled option → catalog hotel matching --------------------------------

/**
 * The outcome of linking one crawled hotel option to the shared catalog
 * (docs/engine/tour-variants-and-pricing.md §Crawl matching). `matched` is the
 * only outcome that sets the link; every other value is why the option stayed
 * unlinked, which is what the operator's review list shows. Null means the
 * crawl never judged the option (a manual one, or one linked another way).
 */
export enum TourHotelMatch {
  MATCHED = 'matched',
  /** The option names no hotel, only a room basis. */
  HOTEL_MISSING = 'hotel_missing',
  /** "4-star hotel", "or similar", "to be announced": not one property. */
  HOTEL_VAGUE = 'hotel_vague',
  /** The destination did not resolve to a place. */
  CITY_UNKNOWN = 'city_unknown',
  /** The destination named several catalog cities. */
  CITY_AMBIGUOUS = 'city_ambiguous',
  /**
   * The destination is a country, or a city the title does not name — a
   * transit stop or one stop of a multi-city trip, not proof of the hotel's.
   */
  CITY_UNCONFIRMED = 'city_unconfirmed',
  /** No approved hotel in the city has this exact name or reviewed alias. */
  NOT_FOUND = 'not_found',
  /** Only a pending proposal has this name; unreviewed names never link. */
  PENDING_ONLY = 'pending_only',
  /** Two or more approved hotels in the city share this name. */
  HOTEL_AMBIGUOUS = 'hotel_ambiguous',
}

/** Every outcome that leaves an option unlinked: the review list's filter. */
export const UNMATCHED_HOTEL_REASONS = Object.values(TourHotelMatch).filter(
  (reason) => reason !== TourHotelMatch.MATCHED,
);
