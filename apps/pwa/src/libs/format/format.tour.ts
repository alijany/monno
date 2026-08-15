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

export interface TourPriceFields {
  priceAmount?: number | null;
  priceToAmount?: number | null;
  priceCurrency?: string;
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
    tour.priceToAmount != null && tour.priceToAmount !== tour.priceAmount;

  return {
    known: true,
    amount: formatters.amount(tour.priceAmount),
    upperAmount: hasRange ? formatters.amount(tour.priceToAmount!) : undefined,
    currency: formatters.currency(tour.priceCurrency),
  };
}

export const capacityTones: Record<TourCapacity, string> = {
  available: 'bg-emerald-50 text-emerald-700 ring-emerald-600/15',
  filled: 'bg-rose-50 text-rose-700 ring-rose-600/15',
  unknown: 'bg-slate-100 text-slate-600 ring-slate-500/15',
};

/** Hotel rating as stars, capped at five and never invented. */
export function formatStars(stars?: number): string | undefined {
  if (stars == null || stars < 1) return undefined;
  return '★'.repeat(Math.min(Math.round(stars), 5));
}
