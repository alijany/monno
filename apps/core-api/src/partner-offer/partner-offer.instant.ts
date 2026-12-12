import {
  RateTable,
  TomanPrice,
  toToman,
} from 'src/exchange-rate/exchange-rate.convert';
import type { AgencyEntity } from 'src/agency/agency.entity';
import type { HeldSeats } from 'src/tour-order/tour-order.seats';
import { activeVariants, isDepartureSoldOut } from 'src/tour/tour.availability';
import { TourPriceBasis } from 'src/tour/tour.constants';
import { upcomingDepartures } from 'src/tour/tour.departure';
import type { TourDepartureEntity } from 'src/tour/tour-departure.entity';
import type { TourEntity } from 'src/tour/tour.entity';
import type { TourVariantEntity } from 'src/tour/tour-variant.entity';
import { effectivePriceBasis, listedParts } from 'src/tour/tour.price';
import type { PartnerOfferEntity } from './partner-offer.entity';

/**
 * Instant checkout (docs/engine/partner-sales.md §Bookings): the traveler pays
 * at once and the agency confirms afterwards, instead of the agency quoting
 * first. The agency sets a default; each offered tour follows it or overrides
 * it. Even when it is on, a choice is paid at once only when its price is
 * final — the reasons it is not are {@link InstantCheckoutBlocker}.
 */
export function instantCheckoutOn(
  offer: Pick<PartnerOfferEntity, 'instantCheckout'> | null | undefined,
  agency: Pick<AgencyEntity, 'instantCheckout'>,
): boolean {
  return offer?.instantCheckout ?? agency.instantCheckout;
}

/**
 * Why a choice needs the agency's quote even with instant checkout on, in the
 * order the agency should fix them:
 * - `date`: no departure date is announced, so there is nothing to pay for yet.
 * - `basis`: the price is per room, a total, or of unknown basis.
 * - `price`: no single price — a range on a tour without options, or none.
 * - `rate`: a foreign or mixed-currency price with no current exchange rate.
 * - `sold_out`: the option, or every upcoming date, is sold out.
 */
export type InstantCheckoutBlocker =
  | 'date'
  | 'basis'
  | 'price'
  | 'rate'
  | 'sold_out';

const BLOCKER_ORDER: InstantCheckoutBlocker[] = [
  'date',
  'basis',
  'price',
  'rate',
  'sold_out',
];

/**
 * A per-person toman price the traveler can pay without the agency looking
 * again, or why there is none. A foreign or mixed-currency price is converted
 * at `rates` (docs/engine/tour-variants-and-pricing.md §Mixed-currency prices).
 */
export function instantUnitPrice(
  tour: TourEntity,
  variant: TourVariantEntity | null,
  departure: TourDepartureEntity,
  rates: RateTable,
): { price: TomanPrice } | { blocker: InstantCheckoutBlocker } {
  if (variant?.soldOut) return { blocker: 'sold_out' };
  if (!departure.departureDate) return { blocker: 'date' };
  if (
    effectivePriceBasis(variant ?? tour, tour) !== TourPriceBasis.PER_PERSON
  ) {
    return { blocker: 'basis' };
  }
  const listed = listedParts(tour, variant, departure);
  if (!listed) return { blocker: 'price' };
  const price = toToman(listed, rates);
  return price ? { price } : { blocker: 'rate' };
}

/**
 * How a tour's bookings arrive (docs/engine/partner-sales.md §Bookings).
 * `choices` counts what a traveler can pick — each active hotel option, or
 * without options each date still on sale — and `payable` those paid at once.
 */
export interface InstantCheckoutReadiness {
  /** Whether instant checkout applies to this tour at all. */
  on: boolean;
  choices: number;
  /** Zero while `on` is false. */
  payable: number;
  /** Distinct reasons the other choices need a quote; empty while `on` is false. */
  blockers: InstantCheckoutBlocker[];
}

/**
 * The static half of the path rule `TourOrderService.terms` applies per
 * booking. A seat count too small for the party is the one condition left
 * out: it depends on how many travel. `tour.agency`, `tour.variants` and
 * `tour.departures` must be loaded.
 */
export function instantCheckoutReadiness(
  tour: TourEntity,
  offer: Pick<PartnerOfferEntity, 'instantCheckout'> | null | undefined,
  rates: RateTable,
  held: HeldSeats,
): InstantCheckoutReadiness {
  const on = instantCheckoutOn(offer, tour.agency);
  const variants = activeVariants(tour);
  const departures = upcomingDepartures(tour.departures.getItems()).filter(
    (departure) => !isDepartureSoldOut(departure, held),
  );

  const results = !departures.length
    ? (variants.length ? variants : [null]).map(
        () => ({ blocker: 'sold_out' } as const),
      )
    : variants.length
    ? // With options a departure's price is display-only, so any one date
      // answers for all of them.
      variants.map((variant) =>
        instantUnitPrice(tour, variant, departures[0], rates),
      )
    : departures.map((departure) =>
        instantUnitPrice(tour, null, departure, rates),
      );

  if (!on) {
    return { on, choices: results.length, payable: 0, blockers: [] };
  }
  const found = new Set(
    results.flatMap((result) => ('blocker' in result ? [result.blocker] : [])),
  );
  return {
    on,
    choices: results.length,
    payable: results.filter((result) => 'price' in result).length,
    blockers: BLOCKER_ORDER.filter((blocker) => found.has(blocker)),
  };
}
