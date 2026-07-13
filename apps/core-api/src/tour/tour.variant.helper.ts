import { normalizePart } from './tour.fingerprint';

/**
 * Identity of a variant *within its tour* (M2.5). Sites don't give hotel
 * options stable ids, so identity is the normalized `(hotelName, roomBasis)`
 * pair. Returns undefined when both are missing — such a row is not a SKU
 * (fold its price into the tour range instead of inventing an anonymous
 * variant, see docs/engine/tour-variants-and-pricing.md §2).
 */
export function computeVariantKey(
  hotelName?: string | null,
  roomBasis?: string | null,
): string | undefined {
  const hotel = normalizePart(hotelName);
  const room = normalizePart(roomBasis);
  if (!hotel && !room) return undefined;
  return `${hotel}|${room}`;
}

/**
 * Derive a tour's price *range* from its variant prices — `from` is the
 * cheapest option ("از قیمت"), `to` the most expensive. Ignores absent /
 * non-positive prices; returns an empty range when none are usable (the tour
 * then keeps its own directly-extracted price, never a guessed range).
 */
export function deriveTourPriceRange(prices: (number | null | undefined)[]): {
  from?: number;
  to?: number;
} {
  const usable = prices.filter(
    (p): p is number => typeof p === 'number' && Number.isFinite(p) && p > 0,
  );
  if (usable.length === 0) return {};
  return { from: Math.min(...usable), to: Math.max(...usable) };
}

/** The subset of a variant this module needs to price the parent tour. */
export interface VariantPricingInput {
  hotelName?: string | null;
  hotelStars?: number | null;
  roomBasis?: string | null;
  priceAmount?: number | null;
}

/** The tour-level fields tour pricing writes back to. */
export interface TourPricingFields {
  priceAmount?: number;
  priceToAmount?: number;
  hotelName?: string;
  hotelStars?: number;
}

/**
 * Shared tour-from-variants pricing rule (M2.5), used by both the crawl sink
 * and manual entry so they never diverge: when variants carry prices the tour
 * price becomes their min→max range (overriding a single extracted price), and
 * a tour with exactly one hotel option denormalizes that hotel onto the tour
 * for cheap list rendering (multi-option tours leave hotel null).
 */
export function applyTourPricing(
  fields: TourPricingFields,
  variants: VariantPricingInput[],
): void {
  const range = deriveTourPriceRange(variants.map((v) => v.priceAmount));
  if (range.from !== undefined) {
    fields.priceAmount = range.from;
    fields.priceToAmount = range.to;
  }
  const keyed = variants.filter((v) =>
    computeVariantKey(v.hotelName, v.roomBasis),
  );
  if (keyed.length === 1 && keyed[0].hotelName) {
    fields.hotelName = keyed[0].hotelName;
    if (keyed[0].hotelStars !== undefined && keyed[0].hotelStars !== null) {
      fields.hotelStars = keyed[0].hotelStars;
    }
  }
}
