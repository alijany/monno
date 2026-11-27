export enum PartnerOfferStatus {
  OPEN = 'open',
  CLOSED = 'closed',
}

/**
 * The cancellation policies an offer can be sold under. v1 has one: the
 * Article 12 table in docs/discovery/partner-tour-sales.md §Traveler cancels a
 * predefined package. Its traveler-facing text lives in the PWA catalog under
 * `partnerOffer.policy.standard_package_v1`.
 */
export enum PartnerOfferPolicy {
  STANDARD_PACKAGE_V1 = 'standard_package_v1',
}

/** Commission is stored in basis points: 1 = 0.01%, 10000 = 100%. */
export const COMMISSION_BP_MIN = 1;
export const COMMISSION_BP_MAX = 10000;

/** The only currency an offer can be opened in until conversion terms exist. */
export const PARTNER_OFFER_CURRENCY = 'IRT';

/** Why a tour cannot be opened to partners, in the order they are checked. */
export type PartnerOfferIneligibility =
  | 'tour_not_listed'
  | 'currency_unsupported'
  | 'price_unknown';

/**
 * What a partner earns per traveler on `amount` at `basisPoints`, floored to
 * whole currency units. BigInt so a large toman amount times 10 000 cannot
 * lose precision; IRT has exponent 0, so units are whole toman.
 */
export function partnerEarnings(amount: number, basisPoints: number): number {
  return Number((BigInt(amount) * BigInt(basisPoints)) / 10000n);
}
