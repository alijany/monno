import { ReferenceTour, TourPriceBasis } from './leads.tour.types';

/**
 * What a tour's headline price may honestly say (engine §2026-10 manual tour
 * reference, "Information and truthfulness").
 *
 * When a tour has hotel options, their own prices are authoritative: the
 * headline is a range only across options priced in the same currency on the
 * same known basis, and anything else defers to the options. A tour's own
 * price is used only when it has no options. Nothing is converted, multiplied
 * or borrowed from another option.
 */
export type TourPriceSummary =
  | { kind: 'unstated' }
  | {
      kind: 'amount';
      amount: number;
      /** Upper bound of a range the source itself stated. */
      to?: number;
      currency: string;
      basis: TourPriceBasis;
    }
  | {
      kind: 'option_range';
      min: number;
      max: number;
      currency: string;
      basis: TourPriceBasis;
    }
  | { kind: 'see_options' };

export function summarizeTourPrice(
  tour: Pick<
    ReferenceTour,
    'variants' | 'priceAmount' | 'priceToAmount' | 'priceCurrency' | 'priceBasis'
  >,
): TourPriceSummary {
  if (tour.variants.length) {
    const priced = tour.variants.filter((option) => option.priceAmount != null);
    if (!priced.length) return { kind: 'unstated' };

    if (priced.length === 1) {
      const [only] = priced;
      return {
        kind: 'amount',
        amount: only.priceAmount!,
        currency: only.priceCurrency,
        basis: only.priceBasis,
      };
    }

    const units = new Set(
      priced.map((option) => `${option.priceCurrency}|${option.priceBasis}`),
    );
    // Two amounts on an unknown basis are not known to be comparable.
    if (units.size > 1 || priced[0].priceBasis === 'unknown') {
      return { kind: 'see_options' };
    }

    const amounts = priced.map((option) => option.priceAmount!);
    const min = Math.min(...amounts);
    const max = Math.max(...amounts);
    return min === max
      ? {
          kind: 'amount',
          amount: min,
          currency: priced[0].priceCurrency,
          basis: priced[0].priceBasis,
        }
      : {
          kind: 'option_range',
          min,
          max,
          currency: priced[0].priceCurrency,
          basis: priced[0].priceBasis,
        };
  }

  if (tour.priceAmount == null) return { kind: 'unstated' };
  return {
    kind: 'amount',
    amount: tour.priceAmount,
    to:
      tour.priceToAmount != null && tour.priceToAmount !== tour.priceAmount
        ? tour.priceToAmount
        : undefined,
    currency: tour.priceCurrency,
    basis: tour.priceBasis,
  };
}
