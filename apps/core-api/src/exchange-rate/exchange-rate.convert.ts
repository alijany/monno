import { FIXED_TOMAN_RATES, TOMAN } from './exchange-rate.constants';

/**
 * A price as an agency states it: an amount in one currency, optionally plus
 * a second component in another ("990 دلار + 149,900,000 تومان"). Tours,
 * variants and order snapshots all carry this shape.
 */
export interface PriceParts {
  amount?: number | null;
  currency?: string | null;
  addOnAmount?: number | null;
  addOnCurrency?: string | null;
}

/** The toman value of one unit of a currency at one observation. */
export interface RateQuote {
  currency: string;
  toman: number;
  observedAt: Date;
}

/** Usable rates keyed by currency; fixed-rate currencies need no entry. */
export type RateTable = ReadonlyMap<string, RateQuote>;

export const EMPTY_RATES: RateTable = new Map();

/** A price converted to toman, with the foreign rates the conversion used. */
export interface TomanPrice {
  amount: number;
  rates: RateQuote[];
}

/** Whether the price is a plain toman amount, with no second component. */
export function isTomanOnly(parts: PriceParts): boolean {
  return parts.currency === TOMAN && parts.addOnAmount == null;
}

/** The currencies a price is stated in, main component first. */
export function priceCurrencies(parts: PriceParts): string[] {
  const codes = [parts.currency ?? TOMAN];
  if (parts.addOnAmount != null && parts.addOnCurrency) {
    codes.push(parts.addOnCurrency);
  }
  return codes;
}

function tomanPerUnit(
  currency: string | null | undefined,
  rates: RateTable,
  used: Map<string, RateQuote>,
): number | null {
  const code = currency ?? TOMAN;
  const fixed = FIXED_TOMAN_RATES[code];
  if (fixed != null) return fixed;
  const quote = rates.get(code);
  if (!quote || !(quote.toman > 0)) return null;
  used.set(code, quote);
  return quote.toman;
}

/**
 * The toman total of a price, rounded up to a whole toman, or null when it
 * has no positive amount or a component's currency has no usable rate. Never
 * a partial sum: a price that cannot be converted whole is not converted.
 */
export function toToman(
  parts: PriceParts,
  rates: RateTable,
): TomanPrice | null {
  if (parts.amount == null || !(parts.amount > 0)) return null;
  const used = new Map<string, RateQuote>();
  const main = tomanPerUnit(parts.currency, rates, used);
  if (main == null) return null;
  let total = parts.amount * main;
  if (parts.addOnAmount != null) {
    if (!(parts.addOnAmount > 0) || !parts.addOnCurrency) return null;
    const addOn = tomanPerUnit(parts.addOnCurrency, rates, used);
    if (addOn == null) return null;
    total += parts.addOnAmount * addOn;
  }
  return { amount: Math.ceil(total), rates: [...used.values()] };
}
