/**
 * A traveler's information request about one public tour, addressed to the
 * agency that owns it (docs/engine/e7-public-site.md §Traveler requests).
 *
 * `pending` is received but not yet chosen; `accepted` means a staff member
 * deliberately turned it into exactly one lead; `rejected` keeps it visible as
 * intake evidence. None of these is a response, a reservation or a sale.
 */
export enum TravelerRequestStatus {
  PENDING = 'pending',
  ACCEPTED = 'accepted',
  REJECTED = 'rejected',
}

export enum TravelerRequestRejectReason {
  SPAM = 'spam',
  DUPLICATE = 'duplicate',
  NOT_ACTIONABLE = 'not_actionable',
  OTHER = 'other',
}

/**
 * Typed history of a request. `received` is the server-observed submission;
 * the rest are staff decisions. No kind ever carries contact, message or note
 * text.
 */
export enum TravelerRequestTransitionKind {
  RECEIVED = 'received',
  ACCEPTED = 'accepted',
  REJECTED = 'rejected',
  RESTORED = 'restored',
}

export const TRAVELER_REQUEST_NAME_MAX = 100;
export const TRAVELER_REQUEST_MESSAGE_MAX = 1000;
export const TRAVELER_REQUEST_NOTE_MAX = 500;
export const TRAVELER_REQUEST_PAGE_SIZE = 20;
