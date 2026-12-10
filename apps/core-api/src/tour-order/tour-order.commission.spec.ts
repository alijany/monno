import { partnerCommission } from './tour-order.commission';
import { TourOrderStatus } from './tour-order.constants';

const today = new Date(2026, 11, 9);
const past = new Date(2026, 11, 1);
const future = new Date(2026, 11, 20);

function order(overrides: Partial<Parameters<typeof partnerCommission>[0]>) {
  return {
    partner: { id: 1 } as never,
    status: TourOrderStatus.PAID,
    amountMinor: 1_234_567,
    commissionBasisPoints: 1_250,
    refundAmountMinor: null,
    departureDate: future,
    returnDate: null,
    finalConfirmedAt: null,
    ...overrides,
  };
}

describe('partnerCommission', () => {
  it('is null for an order no partner introduced', () => {
    expect(partnerCommission(order({ partner: null }), today)).toBeNull();
  });

  it('awaits the agency price on a requested quote', () => {
    expect(
      partnerCommission(
        order({ status: TourOrderStatus.REQUESTED, amountMinor: null }),
        today,
      ),
    ).toEqual({
      state: 'awaiting_price',
      amountMinor: null,
      currencyCode: 'IRT',
    });
  });

  it.each([TourOrderStatus.CONFIRMED, TourOrderStatus.AWAITING_PAYMENT])(
    'expects the commission on the priced, unpaid %s order',
    (status) => {
      expect(
        partnerCommission(order({ status, amountMinor: 50_000_000 }), today),
      ).toEqual({
        state: 'unpaid',
        amountMinor: 6_250_000,
        currencyCode: 'IRT',
      });
    },
  );

  it('floors once on the order total, not per traveler', () => {
    // 1,234,567 × 12.5% = 154,320.875; three travelers floored apiece and
    // summed would differ.
    expect(partnerCommission(order({}), today)?.amountMinor).toBe(154_320);
  });

  it('is pending while paid and awaiting the final decision', () => {
    expect(partnerCommission(order({ departureDate: past }), today)).toEqual({
      state: 'pending',
      amountMinor: 154_320,
      currencyCode: 'IRT',
    });
  });

  it('is pending while confirmed but the tour has not run', () => {
    expect(
      partnerCommission(
        order({
          finalConfirmedAt: past,
          departureDate: past,
          returnDate: future,
        }),
        today,
      )?.state,
    ).toBe('pending');
  });

  it('is pending on a tour leaving today', () => {
    expect(
      partnerCommission(
        order({ finalConfirmedAt: past, departureDate: today }),
        today,
      )?.state,
    ).toBe('pending');
  });

  it('becomes payable once confirmed and run', () => {
    expect(
      partnerCommission(
        order({
          finalConfirmedAt: past,
          departureDate: past,
          returnDate: past,
        }),
        today,
      ),
    ).toEqual({ state: 'payable', amountMinor: 154_320, currencyCode: 'IRT' });
  });

  it('falls back to the departure date without a return date', () => {
    expect(
      partnerCommission(
        order({ finalConfirmedAt: past, departureDate: past }),
        today,
      )?.state,
    ).toBe('payable');
  });

  it('stays pending on an order with no dates', () => {
    expect(
      partnerCommission(
        order({
          finalConfirmedAt: past,
          departureDate: null,
          returnDate: null,
        }),
        today,
      )?.state,
    ).toBe('pending');
  });

  it('subtracts a refund from the base of a paid order', () => {
    expect(
      partnerCommission(
        order({ amountMinor: 10_000_000, refundAmountMinor: 4_000_000 }),
        today,
      )?.amountMinor,
    ).toBe(750_000);
  });

  it('earns nothing on a fully refunded paid order', () => {
    expect(
      partnerCommission(order({ refundAmountMinor: 1_234_567 }), today)
        ?.amountMinor,
    ).toBe(0);
  });

  it.each([
    TourOrderStatus.CANCELED,
    TourOrderStatus.EXPIRED,
    TourOrderStatus.DECLINED,
    TourOrderStatus.REFUND_PENDING,
    TourOrderStatus.REFUNDED,
  ])('earns nothing on a %s order', (status) => {
    expect(
      partnerCommission(
        order({
          status,
          refundAmountMinor: status.startsWith('refund') ? 1_234_567 : null,
        }),
        today,
      ),
    ).toEqual({ state: 'none', amountMinor: 0, currencyCode: 'IRT' });
  });
});
