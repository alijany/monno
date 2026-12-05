import { TOMAN } from 'src/exchange-rate/exchange-rate.constants';
import {
  EMPTY_RATES,
  PriceParts,
  RateTable,
  toToman,
} from 'src/exchange-rate/exchange-rate.convert';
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

/** The subset of a variant this module needs to price the parent tour. */
export interface VariantPricingInput {
  hotelName?: string | null;
  hotelStars?: number | null;
  roomBasis?: string | null;
  priceAmount?: number | null;
  priceCurrency?: string | null;
  priceAddOnAmount?: number | null;
  priceAddOnCurrency?: string | null;
}

/** The tour-level fields tour pricing writes back to. */
export interface TourPricingFields {
  priceAmount?: number;
  priceToAmount?: number;
  priceCurrency?: string;
  priceAddOnAmount?: number | null;
  priceAddOnCurrency?: string | null;
  priceToAddOnAmount?: number | null;
  hotelName?: string;
  hotelStars?: number;
}

const asParts = (option: VariantPricingInput): PriceParts => ({
  amount: option.priceAmount,
  currency: option.priceCurrency ?? TOMAN,
  addOnAmount: option.priceAddOnAmount,
  addOnCurrency: option.priceAddOnCurrency,
});

/** Options stated in the same currencies can be compared amount by amount. */
const structureOf = (option: VariantPricingInput) =>
  `${option.priceCurrency ?? TOMAN}|${
    option.priceAddOnAmount != null ? option.priceAddOnCurrency ?? '' : ''
  }`;

/**
 * Derive a tour's price *range* from its options — `from` is the cheapest
 * option ("از قیمت"), `to` the most expensive. Ignores absent / non-positive
 * prices; returns an empty range when none are usable (the tour then keeps
 * its own directly-extracted price, never a guessed range).
 *
 * Mixed-currency options (docs/engine/tour-variants-and-pricing.md
 * §Mixed-currency prices) are ranked by their toman value when every one of
 * them converts at `rates`. Otherwise only the options stated in the same
 * currencies as the first one are ranked, by main amount then add-on — exact
 * whenever their add-ons are equal, which is how agencies write them. `to`
 * always shares `from`'s currencies, so the stored range reads as one unit.
 */
export function deriveTourPriceRange(
  options: VariantPricingInput[],
  rates: RateTable = EMPTY_RATES,
): { from?: VariantPricingInput; to?: VariantPricingInput } {
  const usable = options.filter(
    (option) =>
      typeof option.priceAmount === 'number' &&
      Number.isFinite(option.priceAmount) &&
      option.priceAmount > 0,
  );
  if (usable.length === 0) return {};

  const toman = usable.map((option) => toToman(asParts(option), rates));
  let ranked: { option: VariantPricingInput; key: [number, number] }[];
  if (toman.every((value) => value != null)) {
    ranked = usable.map((option, index) => ({
      option,
      key: [toman[index]!.amount, 0],
    }));
  } else {
    const structure = structureOf(usable[0]);
    ranked = usable
      .filter((option) => structureOf(option) === structure)
      .map((option) => ({
        option,
        key: [option.priceAmount!, option.priceAddOnAmount ?? 0],
      }));
  }
  const compare = (a: (typeof ranked)[number], b: (typeof ranked)[number]) =>
    a.key[0] - b.key[0] || a.key[1] - b.key[1];
  ranked.sort(compare);

  const from = ranked[0].option;
  const sameUnit = ranked.filter(
    (entry) => structureOf(entry.option) === structureOf(from),
  );
  return { from, to: sameUnit[sameUnit.length - 1].option };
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
  rates: RateTable = EMPTY_RATES,
): void {
  const { from, to } = deriveTourPriceRange(variants, rates);
  if (from && to) {
    fields.priceAmount = from.priceAmount!;
    fields.priceCurrency = from.priceCurrency ?? TOMAN;
    fields.priceAddOnAmount = from.priceAddOnAmount ?? null;
    fields.priceAddOnCurrency =
      from.priceAddOnAmount != null ? from.priceAddOnCurrency ?? null : null;
    fields.priceToAmount = to.priceAmount!;
    fields.priceToAddOnAmount = to.priceAddOnAmount ?? null;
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
