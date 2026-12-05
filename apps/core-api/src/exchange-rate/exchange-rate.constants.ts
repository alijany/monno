/**
 * Exchange rates for pricing tours that agencies state in a foreign currency,
 * alone or mixed with toman ("990 دلار + 149,900,000 تومان").
 * docs/engine/tour-variants-and-pricing.md §Mixed-currency prices.
 */

/** The currency every payment and order total is in. */
export const TOMAN = 'IRT';

/** Currencies with a fixed toman value; never fetched. */
export const FIXED_TOMAN_RATES: Readonly<Record<string, number>> = {
  IRT: 1,
  IRR: 0.1,
};

/**
 * The foreign currencies extraction recognises (`detectCurrency`), mapped to
 * the provider's slug. A currency missing here can be stored on a tour but is
 * never converted, so such a tour stays on the agency-quote path.
 */
export const RATE_PROVIDER_SLUGS: Readonly<Record<string, string>> = {
  USD: 'united-states-dollar',
  EUR: 'euro',
  AED: 'united-arab-emirates-dirham',
};

export const RATE_PROVIDER = 'arzdigital';
export const RATE_PROVIDER_URL = 'https://api.arzdigital.com/v1/prices';

/**
 * One provider call per interval, all currencies in it. The free plan allows
 * 300 calls a day; 15 minutes spends 96, leaving room for restarts.
 */
export const RATE_REFRESH_INTERVAL_MS = 15 * 60_000;

/**
 * The refresh is checked every 5 minutes, and a tick lands a few seconds
 * short of the interval after the last fetch; without this slack every
 * fetch would wait for the following tick, 20 minutes apart.
 */
export const RATE_REFRESH_SLACK_MS = 60_000;

/**
 * A rate the provider has not updated for longer than this is not used to
 * charge anyone: the tour falls back to the agency's quote instead.
 */
export const RATE_MAX_AGE_MS = 24 * 60 * 60_000;

export const RATE_FETCH_TIMEOUT_MS = 10_000;

/**
 * Every currency a stored price can be converted from: fixed-rate ones and
 * those the provider is asked for. A query that must stay synchronous
 * (`listedOfferWhere`) filters on this; whether a rate is current enough to
 * charge with is still decided per price at `ExchangeRateService.currentRates`.
 */
export const CONVERTIBLE_CURRENCIES: readonly string[] = [
  ...Object.keys(FIXED_TOMAN_RATES),
  ...Object.keys(RATE_PROVIDER_SLUGS),
];
