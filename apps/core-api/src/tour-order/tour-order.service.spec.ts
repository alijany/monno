import { PartnerOfferEntity } from 'src/partner-offer/partner-offer.entity';
import { TourPriceBasis, TourSourceStatus } from 'src/tour/tour.constants';
import { TourDepartureEntity } from 'src/tour/tour-departure.entity';
import { TourVariantEntity } from 'src/tour/tour-variant.entity';
import { TourEntity } from 'src/tour/tour.entity';
import { TourOrderPath } from './tour-order.constants';
import { TourOrderService } from './tour-order.service';

interface Case {
  basis?: TourPriceBasis;
  crawled?: boolean;
  agencyBasis?: TourPriceBasis;
  instantCheckout?: boolean;
  /** The tour's own choice on its offer; null follows the agency. */
  offerInstant?: boolean | null;
  variants?: Partial<TourVariantEntity>[];
  variantId?: number;
  departures?: Partial<TourDepartureEntity>[];
  /** Defaults to the first date; null sends none. */
  departureId?: number | null;
  /** Seats orders hold, by departure id. */
  held?: Record<number, number>;
}

/** A single-priced toman tour with an open offer, previewed for two people. */
function preview({
  basis = TourPriceBasis.UNKNOWN,
  crawled = true,
  agencyBasis = TourPriceBasis.PER_PERSON,
  instantCheckout = true,
  offerInstant = null,
  variants = [],
  variantId,
  departures = [departure(11)],
  departureId = departures[0]?.id,
  held = {},
}: Case = {}) {
  const tour = {
    id: 1,
    priceBasis: basis,
    priceAmount: 1_000_000,
    priceCurrency: 'IRT',
    sourceChannel: crawled ? { id: 1 } : undefined,
    agency: { name: 'Agency', defaultPriceBasis: agencyBasis, instantCheckout },
    variants: { getItems: () => variants },
    departures: { getItems: () => departures },
  };
  const em = {
    findOne: async (entity: unknown) => {
      if (entity === TourEntity) return tour;
      if (entity === PartnerOfferEntity) {
        return { id: 1, instantCheckout: offerInstant };
      }
      return null;
    },
    getConnection: () => ({
      execute: async (_: string, ids: number[]) =>
        ids.map((id) => ({ id, held: String(held[id] ?? 0) })),
    }),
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
  return service.preview({
    tourId: 1,
    travelerCount: 2,
    departureId: departureId ?? undefined,
    variantId,
  });
}

/** An open date far enough ahead to stay upcoming. */
const departure = (
  id: number,
  overrides: Partial<TourDepartureEntity> = {},
): Partial<TourDepartureEntity> => ({
  id,
  departureDate: new Date(`2099-01-0${id - 10}T00:00:00Z`),
  sourceStatus: TourSourceStatus.ACTIVE,
  soldOut: false,
  ...overrides,
});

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
    [
      'the entered seats cannot seat the party',
      { departures: [departure(11, { seatCapacity: 1 })] },
    ],
  ])('asks the agency for a quote when %s', async (_, input) => {
    await expect(preview(input)).resolves.toMatchObject({
      path: TourOrderPath.QUOTE,
      amountMinor: null,
    });
  });

  it('lets the tour turn instant checkout off against the agency', async () => {
    await expect(preview({ offerInstant: false })).resolves.toMatchObject({
      path: TourOrderPath.QUOTE,
    });
  });

  it('lets the tour turn instant checkout on against the agency', async () => {
    await expect(
      preview({ instantCheckout: false, offerInstant: true }),
    ).resolves.toMatchObject({ path: TourOrderPath.IMMEDIATE });
  });

  it('prices a hotel option without a basis like its manual tour', async () => {
    const option = {
      id: 7,
      priceBasis: TourPriceBasis.UNKNOWN,
      priceAmount: 2_500_000,
      priceCurrency: 'IRT',
      sourceStatus: TourSourceStatus.ACTIVE,
      soldOut: false,
    };
    await expect(
      preview({
        basis: TourPriceBasis.PER_PERSON,
        crawled: false,
        variants: [option],
        variantId: 7,
      }),
    ).resolves.toMatchObject({
      path: TourOrderPath.IMMEDIATE,
      amountMinor: 5_000_000,
    });
    await expect(
      preview({
        basis: TourPriceBasis.PER_PERSON,
        crawled: false,
        variants: [{ ...option, priceBasis: TourPriceBasis.PER_ROOM }],
        variantId: 7,
      }),
    ).resolves.toMatchObject({ path: TourOrderPath.QUOTE });
  });

  it('keeps a stated per-person basis over the agency default', async () => {
    await expect(
      preview({
        basis: TourPriceBasis.PER_PERSON,
        agencyBasis: TourPriceBasis.TOTAL,
        crawled: false,
        departures: [departure(11, { seatCapacity: 2 })],
      }),
    ).resolves.toMatchObject({ path: TourOrderPath.IMMEDIATE });
  });
});

describe('booking a departure', () => {
  const dates = [departure(11), departure(12)];

  it('requires a date, the undated one included', async () => {
    const undated = departure(11, { departureDate: null });
    for (const departures of [dates, [undated]]) {
      await expect(
        preview({ departures, departureId: null }),
      ).rejects.toMatchObject({ code: 'tour_order.departure_required' });
    }
  });

  it('refuses a date that is not one of the tour’s', async () => {
    await expect(
      preview({ departures: dates, departureId: 99 }),
    ).rejects.toMatchObject({ code: 'tour_order.departure_invalid' });
  });

  it('counts the seats held on the chosen date only', async () => {
    await expect(
      preview({
        departures: [departure(11, { seatCapacity: 5 }), dates[1]],
        held: { 11: 2, 12: 9 },
      }),
    ).resolves.toMatchObject({
      path: TourOrderPath.IMMEDIATE,
      remainingSeats: 3,
      seatsSufficient: true,
    });
  });

  it('asks the agency for a quote when no date is announced', async () => {
    await expect(
      preview({
        offerInstant: true,
        departures: [departure(11, { departureDate: null })],
      }),
    ).resolves.toMatchObject({ path: TourOrderPath.QUOTE, amountMinor: null });
  });

  it('charges the price the departure states over the tour’s', async () => {
    await expect(
      preview({
        departures: [
          departure(11, { priceAmount: 1_500_000, priceCurrency: 'IRT' }),
        ],
        departureId: 11,
      }),
    ).resolves.toMatchObject({
      amountMinor: 3_000_000,
      listedPrice: { amount: 1_500_000 },
    });
  });
});

describe('booking what is sold out', () => {
  const full = { soldOut: true };
  const option = (
    id: number,
    soldOut: boolean,
  ): Partial<TourVariantEntity> => ({
    id,
    priceBasis: TourPriceBasis.PER_PERSON,
    priceAmount: 1_000_000,
    priceCurrency: 'IRT',
    sourceStatus: TourSourceStatus.ACTIVE,
    soldOut,
  });

  it.each<[string, Case, string]>([
    [
      'a date marked full',
      { departures: [departure(11, full), departure(12)] },
      'tour_order.sold_out',
    ],
    [
      'a date whose last seat is held',
      {
        departures: [departure(11, { seatCapacity: 3 }), departure(12)],
        held: { 11: 3 },
      },
      'tour_order.sold_out',
    ],
    [
      'a tour whose every date is full',
      { departures: [departure(11, full), departure(12, full)] },
      'tour_order.sold_out',
    ],
    [
      'an undated tour marked full',
      { departures: [departure(11, { departureDate: null, ...full })] },
      'tour_order.sold_out',
    ],
    [
      'a hotel marked full',
      { variants: [option(7, true), option(8, false)], variantId: 7 },
      'tour_order.variant_sold_out',
    ],
    [
      'a tour whose every hotel is full',
      { variants: [option(7, true), option(8, true)], variantId: 7 },
      'tour_order.sold_out',
    ],
  ])('refuses %s on both paths', async (_, input, code) => {
    for (const instantCheckout of [true, false]) {
      await expect(
        preview({ ...input, instantCheckout }),
      ).rejects.toMatchObject({ code });
    }
  });
});
