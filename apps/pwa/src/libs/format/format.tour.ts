/**
 * Tour rendering rules, shared by the public listing and the operator panel.
 *
 * The reason this lives in `libs/`: a null price or capacity must render as an
 * explicit unknown, never a guess or a placeholder zero (Invariant 4 — the same
 * rule the engagement agent obeys when it answers a DM). Two domains render
 * tours now, and that rule must not drift between them.
 *
 * Everything here is locale-neutral on purpose — assembly rules, CSS tones and
 * glyphs. Anything a reader *reads* is a translated string and belongs to the
 * domain that renders it (`my-tours.format.ts`), because the wording and the
 * calendar both follow the active locale.
 */

export type TourCapacity = 'available' | 'filled' | 'unknown';

/**
 * How current a tour's facts are, as the backend derives it for every read
 * (`tour.freshness.ts`): a crawled tour's own last observation and its
 * reconfirmation deadline, or facts the agency entered itself.
 */
export type TourFreshness =
  | {
      basis: 'source';
      state: 'current' | 'stale' | 'unknown';
      lastObservedAt: string;
      confirmBy?: string;
    }
  | { basis: 'agency'; updatedAt: string };

/**
 * Whether a crawled tour's facts are past, or without, a reconfirmation
 * deadline. Such a tour stays listed, but nothing on it may read as current
 * availability, and the traveler is told to confirm with the agency.
 */
export function needsReconfirmation(freshness: TourFreshness): boolean {
  return freshness.basis === 'source' && freshness.state !== 'current';
}

/**
 * The capacity a page may present as current. A sold-out or unknown capacity
 * is never an availability claim and shows as recorded; an "available" the
 * evidence can no longer vouch for shows as nothing at all.
 */
export function presentableCapacity(
  capacity: TourCapacity,
  freshness: TourFreshness,
): TourCapacity | undefined {
  return capacity === 'available' && needsReconfirmation(freshness)
    ? undefined
    : capacity;
}

/** The reconfirmation notice's tone, distinct from every capacity tone. */
export const reconfirmTone = 'bg-amber-50 text-amber-700 ring-amber-100';

export interface TourPriceFields {
  priceAmount?: number | null;
  priceToAmount?: number | null;
  priceCurrency?: string;
  /**
   * Mixed-currency price: the "+ 149,900,000 تومان" part of the starting
   * price, and of the top of the range, in `priceAddOnCurrency`.
   */
  priceAddOnAmount?: number | null;
  priceAddOnCurrency?: string | null;
  priceToAddOnAmount?: number | null;
}

/** The second component of a mixed-currency price, localized. */
export interface FormattedAddOn {
  amount: string;
  currency: string;
}

export type FormattedPrice =
  | {
      /** The source never stated a price — show the contact path. */
      known: false;
    }
  | {
      known: true;
      /** Localized lower bound. */
      amount: string;
      /** Upper bound — present only when the tour spans several hotel options. */
      upperAmount?: string;
      currency: string;
      /** Mixed-currency price: added to `amount` ("990 دلار + …"). */
      addOn?: FormattedAddOn;
      /** Added to `upperAmount`; same currency as `addOn`. */
      upperAddOn?: FormattedAddOn;
    };

export interface TourPriceFormatters {
  amount: (value: number) => string;
  currency: (code: string | undefined) => string;
}

/**
 * A tour's price is a *range* over its hotel options (M2.5): the cheapest
 * variant is the "از قیمت", the dearest closes the range.
 */
export function formatTourPrice(
  tour: TourPriceFields,
  formatters: TourPriceFormatters,
): FormattedPrice {
  if (tour.priceAmount == null) return { known: false };

  const hasRange =
    tour.priceToAmount != null &&
    (tour.priceToAmount !== tour.priceAmount ||
      (tour.priceToAddOnAmount ?? null) !== (tour.priceAddOnAmount ?? null));
  const addOn = (amount: number | null | undefined) =>
    amount != null && tour.priceAddOnCurrency
      ? {
          amount: formatters.amount(amount),
          currency: formatters.currency(tour.priceAddOnCurrency),
        }
      : undefined;

  return {
    known: true,
    amount: formatters.amount(tour.priceAmount),
    upperAmount: hasRange ? formatters.amount(tour.priceToAmount!) : undefined,
    currency: formatters.currency(tour.priceCurrency),
    addOn: addOn(tour.priceAddOnAmount),
    upperAddOn: hasRange ? addOn(tour.priceToAddOnAmount) : undefined,
  };
}

/**
 * A mixed price's second component as it follows the first: `+ ۱۴۹٬۹۰۰٬۰۰۰ تومان`.
 * The plus joins two amounts the traveler pays together; it reads the same in
 * either direction, so it is not a translated string.
 */
export function addOnText(addOn: FormattedAddOn): string {
  return `+ ${addOn.amount} ${addOn.currency}`;
}

export const capacityTones: Record<TourCapacity, string> = {
  // The shared status tones (`DESIGN_LANGUAGE.md`).
  available: 'bg-emerald-50 text-emerald-700 ring-emerald-100',
  filled: 'bg-red-50 text-red-700 ring-red-100',
  unknown: 'bg-slate-50 text-slate-600 ring-slate-200',
};

/** Hotel rating as stars, capped at five and never invented. */
export function formatStars(stars?: number): string | undefined {
  if (stars == null || stars < 1) return undefined;
  return '★'.repeat(Math.min(Math.round(stars), 5));
}

/** One price as a line of text, with its add-on when it is mixed-currency. */
export function priceText(
  price: {
    amount: number;
    currency?: string | null;
    addOnAmount?: number | null;
    addOnCurrency?: string | null;
  },
  formatters: TourPriceFormatters,
): string {
  const main = `${formatters.amount(price.amount)} ${formatters.currency(price.currency ?? undefined)}`;
  if (price.addOnAmount == null || !price.addOnCurrency) return main;
  return `${main} ${addOnText({
    amount: formatters.amount(price.addOnAmount),
    currency: formatters.currency(price.addOnCurrency),
  })}`;
}
