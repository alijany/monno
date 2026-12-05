import type { RateTable } from 'src/exchange-rate/exchange-rate.convert';
import {
  TourPricingFields,
  VariantPricingInput,
  applyTourPricing,
} from './tour.variant.helper';

const observedAt = new Date('2026-12-05T16:24:38.000Z');
const rates: RateTable = new Map([
  ['USD', { currency: 'USD', toman: 296_000, observedAt }],
]);

const mixed = (
  hotelName: string,
  usd: number,
  toman: number,
): VariantPricingInput => ({
  hotelName,
  priceAmount: usd,
  priceCurrency: 'USD',
  priceAddOnAmount: toman,
  priceAddOnCurrency: 'IRT',
});

describe('applyTourPricing', () => {
  it('keeps the plain toman range as before', () => {
    const fields: TourPricingFields = {};
    applyTourPricing(fields, [
      { hotelName: 'A', priceAmount: 82_900_000 },
      { hotelName: 'B', priceAmount: 43_690_000 },
    ]);
    expect(fields).toMatchObject({
      priceAmount: 43_690_000,
      priceToAmount: 82_900_000,
      priceCurrency: 'IRT',
      priceAddOnAmount: null,
      priceAddOnCurrency: null,
      priceToAddOnAmount: null,
    });
  });

  it('ranges mixed options with the same add-on by their dollar amount', () => {
    const fields: TourPricingFields = {};
    applyTourPricing(fields, [
      mixed('Eden', 990, 149_900_000),
      mixed('Jambuluwuk', 1_050, 149_900_000),
    ]);
    expect(fields).toMatchObject({
      priceAmount: 990,
      priceCurrency: 'USD',
      priceAddOnAmount: 149_900_000,
      priceAddOnCurrency: 'IRT',
      priceToAmount: 1_050,
      priceToAddOnAmount: 149_900_000,
    });
  });

  it('ranks mixed options with different add-ons by their toman value', () => {
    // 990 USD + 149.9M = 442.94M; 1,000 USD + 100M = 396M: the second is cheaper.
    const fields: TourPricingFields = {};
    applyTourPricing(
      fields,
      [mixed('A', 990, 149_900_000), mixed('B', 1_000, 100_000_000)],
      rates,
    );
    expect(fields).toMatchObject({
      priceAmount: 1_000,
      priceAddOnAmount: 100_000_000,
      priceToAmount: 990,
      priceToAddOnAmount: 149_900_000,
    });
  });

  it('never ranges across options stated in different currencies', () => {
    const fields: TourPricingFields = {};
    applyTourPricing(fields, [
      mixed('A', 990, 149_900_000),
      { hotelName: 'B', priceAmount: 500_000_000, priceCurrency: 'IRT' },
    ]);
    // Without rates only the first option's currencies are compared.
    expect(fields).toMatchObject({
      priceAmount: 990,
      priceCurrency: 'USD',
      priceToAmount: 990,
    });
  });
});
