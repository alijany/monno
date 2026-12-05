import { RateTable, toToman } from './exchange-rate.convert';

const observedAt = new Date('2026-12-05T16:24:38.000Z');
const rates: RateTable = new Map([
  ['USD', { currency: 'USD', toman: 296_000, observedAt }],
  ['EUR', { currency: 'EUR', toman: 320_640.5, observedAt }],
]);

/** Totals worked out by hand, never against the function's own output. */
describe('toToman', () => {
  it('keeps a toman price as it is, with no rate', () => {
    expect(toToman({ amount: 18_980_000, currency: 'IRT' }, rates)).toEqual({
      amount: 18_980_000,
      rates: [],
    });
  });

  it('converts rial at its fixed tenth', () => {
    expect(toToman({ amount: 4_500_005, currency: 'IRR' }, rates)).toEqual({
      amount: 450_001,
      rates: [],
    });
  });

  it('adds a mixed price: 990 USD + 149,900,000 toman', () => {
    // 990 × 296,000 = 293,040,000; + 149,900,000 = 442,940,000.
    expect(
      toToman(
        {
          amount: 990,
          currency: 'USD',
          addOnAmount: 149_900_000,
          addOnCurrency: 'IRT',
        },
        rates,
      ),
    ).toEqual({ amount: 442_940_000, rates: [rates.get('USD')] });
  });

  it('rounds a fractional rate up to a whole toman', () => {
    // 3 × 320,640.5 = 961,921.5 → 961,922.
    expect(toToman({ amount: 3, currency: 'EUR' }, rates)?.amount).toBe(
      961_922,
    );
  });

  it.each([
    ['no rate for the currency', { amount: 500, currency: 'AED' }],
    [
      'no rate for the add-on',
      {
        amount: 10_000_000,
        currency: 'IRT',
        addOnAmount: 200,
        addOnCurrency: 'AED',
      },
    ],
    [
      'an add-on without a currency',
      { amount: 990, currency: 'USD', addOnAmount: 1_000 },
    ],
    ['no amount', { amount: null, currency: 'IRT' }],
    ['a zero amount', { amount: 0, currency: 'IRT' }],
  ])('refuses %s, never a partial sum', (_label, parts) => {
    expect(toToman(parts, rates)).toBeNull();
  });
});
