import { ReferenceTour, TourPriceBasis } from './leads.tour.types';

/**
 * What a tour's headline price may honestly say (engine §2026-10 manual tour
 * reference, "Information and truthfulness").
 *
 * When a tour has hotel options, their own prices are authoritative: the
 * headline is a range only across options priced in the same currency on the
 * same known basis, and anything else defers to the options. A tour's own
 * price is used only when it has no options. Nothing is converted, multiplied
 * or borrowed from another option. A mixed-currency price ("990 دلار +
 * 149,900,000 تومان") keeps its add-on, and options are only ranged together
 * when they share it.
 */

/** The second component of a mixed-currency price. */
export interface TourPriceAddOn {
  amount: number;
  currency: string;
}
export type TourPriceSummary =
  | { kind: 'unstated' }
  | {
      kind: 'amount';
      amount: number;
      /** Upper bound of a range the source itself stated. */
      to?: number;
      currency: string;
      /** Added to both ends: a range is only kept when they share it. */
      addOn?: TourPriceAddOn;
      basis: TourPriceBasis;
    }
  | {
      kind: 'option_range';
      min: number;
      max: number;
      currency: string;
      addOn?: TourPriceAddOn;
      basis: TourPriceBasis;
    }
  | { kind: 'see_options' };

export function summarizeTourPrice(
  tour: Pick<
    ReferenceTour,
    | 'variants'
    | 'priceAmount'
    | 'priceToAmount'
    | 'priceCurrency'
    | 'priceAddOnAmount'
    | 'priceAddOnCurrency'
    | 'priceToAddOnAmount'
    | 'priceBasis'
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
        addOn: addOnOf(only.priceAddOnAmount, only.priceAddOnCurrency),
        basis: only.priceBasis,
      };
    }

    const units = new Set(
      priced.map(
        (option) =>
          `${option.priceCurrency}|${option.priceBasis}|${
            option.priceAddOnAmount ?? ''
          }|${option.priceAddOnCurrency ?? ''}`,
      ),
    );
    // Two amounts on an unknown basis are not known to be comparable.
    if (units.size > 1 || priced[0].priceBasis === 'unknown') {
      return { kind: 'see_options' };
    }

    const amounts = priced.map((option) => option.priceAmount!);
    const addOn = addOnOf(
      priced[0].priceAddOnAmount,
      priced[0].priceAddOnCurrency,
    );
    const min = Math.min(...amounts);
    const max = Math.max(...amounts);
    return min === max
      ? {
          kind: 'amount',
          amount: min,
          currency: priced[0].priceCurrency,
          addOn,
          basis: priced[0].priceBasis,
        }
      : {
          kind: 'option_range',
          min,
          max,
          currency: priced[0].priceCurrency,
          addOn,
          basis: priced[0].priceBasis,
        };
  }

  if (tour.priceAmount == null) return { kind: 'unstated' };
  // A range is kept only when both ends share the add-on it is shown with.
  const sameAddOn =
    (tour.priceToAddOnAmount ?? null) === (tour.priceAddOnAmount ?? null);
  return {
    kind: 'amount',
    amount: tour.priceAmount,
    to:
      tour.priceToAmount != null &&
      tour.priceToAmount !== tour.priceAmount &&
      sameAddOn
        ? tour.priceToAmount
        : undefined,
    currency: tour.priceCurrency,
    addOn: addOnOf(tour.priceAddOnAmount, tour.priceAddOnCurrency),
    basis: tour.priceBasis,
  };
}

function addOnOf(
  amount: number | undefined,
  currency: string | undefined,
): TourPriceAddOn | undefined {
  return amount != null && currency ? { amount, currency } : undefined;
}
