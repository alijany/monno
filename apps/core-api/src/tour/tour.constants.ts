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

/** Price basis as published by the source. */
export enum TourPriceBasis {
  PER_PERSON = 'per_person',
  PER_ROOM = 'per_room',
  TOTAL = 'total',
  UNKNOWN = 'unknown',
}
