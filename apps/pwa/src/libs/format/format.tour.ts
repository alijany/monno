/**
 * Tour rendering rules, shared by the public listing and the operator panel.
 *
 * The reason this lives in `libs/`: a null price or capacity must render as an
 * explicit unknown, never a guess or a placeholder zero (Invariant 4 — the same
 * rule the engagement agent obeys when it answers a DM). Two domains render
 * tours now, and that rule must not drift between them.
 */

export const UNKNOWN_LABEL = 'نامشخص';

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

export function formatAmount(value: number): string {
  return value.toLocaleString('fa-IR');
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

/** How the source stated the price — only shown when it actually said. */
export function formatPriceBasis(basis?: string): string | undefined {
  switch (basis) {
    case 'per_person':
      return 'به ازای هر نفر';
    case 'per_room':
      return 'به ازای هر اتاق';
    case 'total':
      return 'قیمت کل';
    default:
      return undefined;
  }
}

/**
 * Prefers the parsed date; falls back to the source's own Jalali text when we
 * never managed to parse one. Returns undefined rather than a fake date.
 *
 * Rendered as "۱۴ شهریور" rather than "۱۴۰۵/۶/۱۴": travelers read months, and
 * a numeric Jalali date on a consumer page reads like a database field.
 */
export function formatTourDate(
  iso?: string,
  raw?: string,
  options: { withYear?: boolean } = {},
): string | undefined {
  if (!iso) return raw || undefined;
  return new Date(iso).toLocaleDateString('fa-IR', {
    day: 'numeric',
    month: 'long',
    ...(options.withYear ? { year: 'numeric' } : {}),
  });
}

/**
 * A trip is a span, so it reads as one: "۱۴ تا ۲۰ شهریور" when both ends share
 * a month, "۲۸ شهریور تا ۳ مهر" when they don't. Falls back to whatever single
 * end we actually know.
 */
export function formatTourDateRange(
  departure: { iso?: string; raw?: string },
  arrival: { iso?: string; raw?: string },
): string | undefined {
  const from = formatTourDate(departure.iso, departure.raw);
  const to = formatTourDate(arrival.iso, arrival.raw);

  if (!from) return to;
  if (!to) return from;

  // Same month and year — say the month once.
  if (departure.iso && arrival.iso) {
    const monthOf = (iso: string) =>
      new Date(iso).toLocaleDateString('fa-IR', {
        month: 'long',
        year: 'numeric',
      });
    if (monthOf(departure.iso) === monthOf(arrival.iso)) {
      const dayOf = (iso: string) =>
        new Date(iso).toLocaleDateString('fa-IR', { day: 'numeric' });
      const month = new Date(departure.iso).toLocaleDateString('fa-IR', {
        month: 'long',
      });
      return `${dayOf(departure.iso)} تا ${dayOf(arrival.iso)} ${month}`;
    }
  }

  return `${from} تا ${to}`;
}

export const capacityLabels: Record<TourCapacity, string> = {
  available: 'ظرفیت موجود',
  filled: 'تکمیل ظرفیت',
  unknown: 'ظرفیت نامشخص',
};

/** Short form for tight spots (variant rows, chips). */
export const capacityShortLabels: Record<TourCapacity, string> = {
  available: 'موجود',
  filled: 'تکمیل',
  unknown: UNKNOWN_LABEL,
};

export const capacityTones: Record<TourCapacity, string> = {
  available: 'bg-emerald-50 text-emerald-700 ring-emerald-600/15',
  filled: 'bg-rose-50 text-rose-700 ring-rose-600/15',
  unknown: 'bg-slate-100 text-slate-600 ring-slate-500/15',
};

/**
 * "تایید شده‌ی ۲ ساعت پیش" — the freshness stamp. Fresh data is the product's
 * whole claim, so how recently an agency confirmed a tour is worth showing.
 */
export function formatRelativeTime(iso?: string): string | undefined {
  if (!iso) return undefined;

  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
  if (minutes < 0) return undefined;
  if (minutes < 1) return 'همین الان';
  if (minutes < 60) return `${formatAmount(minutes)} دقیقه پیش`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${formatAmount(hours)} ساعت پیش`;

  const days = Math.floor(hours / 24);
  if (days < 31) return `${formatAmount(days)} روز پیش`;

  return `${formatAmount(Math.floor(days / 30))} ماه پیش`;
}

/** Nights, when the source stated them ("۳ شب"). */
export function formatNights(nights?: number): string | undefined {
  return nights == null ? undefined : `${formatAmount(nights)} شب`;
}

/** Hotel rating as stars, capped at five and never invented. */
export function formatStars(stars?: number): string | undefined {
  if (stars == null || stars < 1) return undefined;
  return '★'.repeat(Math.min(Math.round(stars), 5));
}
