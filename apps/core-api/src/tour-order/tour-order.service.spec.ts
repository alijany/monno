import { PartnerOfferEntity } from 'src/partner-offer/partner-offer.entity';
import { TourPriceBasis } from 'src/tour/tour.constants';
import { TourEntity } from 'src/tour/tour.entity';
import { TourOrderPath } from './tour-order.constants';
import { TourOrderService } from './tour-order.service';

interface Case {
  basis?: TourPriceBasis;
  crawled?: boolean;
  agencyBasis?: TourPriceBasis;
  instantCheckout?: boolean;
  seatCapacity?: number;
}

/** A single-priced toman tour with an open offer, previewed for two people. */
function preview({
  basis = TourPriceBasis.UNKNOWN,
  crawled = true,
  agencyBasis = TourPriceBasis.PER_PERSON,
  instantCheckout = true,
  seatCapacity,
}: Case = {}) {
  const tour = {
    id: 1,
    priceBasis: basis,
    priceAmount: 1_000_000,
    priceCurrency: 'IRT',
    seatCapacity,
    sourceChannel: crawled ? { id: 1 } : undefined,
    agency: { name: 'Agency', defaultPriceBasis: agencyBasis, instantCheckout },
    variants: { getItems: () => [] },
  };
  const em = {
    findOne: async (entity: unknown) => {
      if (entity === TourEntity) return tour;
      if (entity === PartnerOfferEntity) return { id: 1 };
      return null;
    },
    getConnection: () => ({ execute: async () => [] }),
    getTransactionContext: () => undefined,
  };
  const service = new TourOrderService(
    { fork: () => em } as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    { currentRates: async () => new Map() } as never,
  );
  return service.preview({ tourId: 1, travelerCount: 2 });
}

describe('booking path', () => {
  it('pays a crawled unknown basis at the agency default, seats unknown', async () => {
    await expect(preview()).resolves.toMatchObject({
      path: TourOrderPath.IMMEDIATE,
      amountMinor: 2_000_000,
      remainingSeats: null,
    });
  });

  it.each<[string, Case]>([
    ['instant checkout is off', { instantCheckout: false }],
    [
      'the agency default is per room',
      { agencyBasis: TourPriceBasis.PER_ROOM },
    ],
    ['the page stated another basis', { basis: TourPriceBasis.PER_ROOM }],
    ['a manual tour said unknown', { crawled: false }],
    ['the entered seats cannot seat the party', { seatCapacity: 1 }],
  ])('asks the agency for a quote when %s', async (_, input) => {
    await expect(preview(input)).resolves.toMatchObject({
      path: TourOrderPath.QUOTE,
      amountMinor: null,
    });
  });

  it('keeps a stated per-person basis over the agency default', async () => {
    await expect(
      preview({
        basis: TourPriceBasis.PER_PERSON,
        agencyBasis: TourPriceBasis.TOTAL,
        crawled: false,
        seatCapacity: 2,
      }),
    ).resolves.toMatchObject({ path: TourOrderPath.IMMEDIATE });
  });
});
