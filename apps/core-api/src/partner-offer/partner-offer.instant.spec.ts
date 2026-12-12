import { TourPriceBasis, TourSourceStatus } from 'src/tour/tour.constants';
import type { TourDepartureEntity } from 'src/tour/tour-departure.entity';
import type { TourEntity } from 'src/tour/tour.entity';
import type { TourVariantEntity } from 'src/tour/tour-variant.entity';
import { instantCheckoutReadiness } from './partner-offer.instant';

const option = (
  overrides: Partial<TourVariantEntity> = {},
): Partial<TourVariantEntity> => ({
  priceBasis: TourPriceBasis.UNKNOWN,
  priceAmount: 2_000_000,
  priceCurrency: 'IRT',
  sourceStatus: TourSourceStatus.ACTIVE,
  soldOut: false,
  ...overrides,
});

const date = (
  overrides: Partial<TourDepartureEntity> = {},
): Partial<TourDepartureEntity> => ({
  id: 11,
  departureDate: new Date('2099-01-01T00:00:00Z'),
  sourceStatus: TourSourceStatus.ACTIVE,
  soldOut: false,
  ...overrides,
});

function readiness({
  variants = [] as Partial<TourVariantEntity>[],
  departures = [date()],
  held = new Map<number, number>(),
  basis = TourPriceBasis.PER_PERSON,
  currency = 'IRT',
  agencyInstant = true,
  offerInstant = null as boolean | null,
} = {}) {
  const tour = {
    priceBasis: basis,
    priceAmount: 1_000_000,
    priceCurrency: currency,
    sourceChannel: undefined,
    agency: {
      instantCheckout: agencyInstant,
      defaultPriceBasis: TourPriceBasis.PER_PERSON,
    },
    variants: { getItems: () => variants },
    departures: { getItems: () => departures },
  } as unknown as TourEntity;
  return instantCheckoutReadiness(
    tour,
    { instantCheckout: offerInstant },
    new Map(),
    held,
  );
}

describe('instant checkout readiness', () => {
  it('pays every option that inherits the tour’s per-person basis', () => {
    expect(readiness({ variants: [option(), option()] })).toEqual({
      on: true,
      choices: 2,
      payable: 2,
      blockers: [],
    });
  });

  it('names why the other options need a quote', () => {
    expect(
      readiness({
        variants: [
          option(),
          option({ priceBasis: TourPriceBasis.PER_ROOM }),
          option({ soldOut: true }),
          option({ priceCurrency: 'USD' }),
        ],
      }),
    ).toEqual({
      on: true,
      choices: 4,
      payable: 1,
      blockers: ['basis', 'rate', 'sold_out'],
    });
  });

  it('counts nothing as payable while the setting is off', () => {
    expect(readiness({ offerInstant: false })).toEqual({
      on: false,
      choices: 1,
      payable: 0,
      blockers: [],
    });
    expect(
      readiness({ agencyInstant: false, offerInstant: true }),
    ).toMatchObject({ on: true, payable: 1 });
  });

  it('needs a quote for a manual tour of unknown basis', () => {
    expect(readiness({ basis: TourPriceBasis.UNKNOWN })).toMatchObject({
      payable: 0,
      blockers: ['basis'],
    });
  });

  it.each<[string, Partial<TourDepartureEntity>, Map<number, number>]>([
    ['marked full', { soldOut: true }, new Map()],
    ['out of counted seats', { seatCapacity: 4 }, new Map([[11, 4]])],
  ])('pays nothing on a date %s', (_, overrides, held) => {
    expect(
      readiness({
        variants: [option()],
        departures: [date(overrides)],
        held,
      }),
    ).toMatchObject({ choices: 1, payable: 0, blockers: ['sold_out'] });
  });

  it('never pays for a tour that announces no date', () => {
    expect(
      readiness({ departures: [date({ departureDate: null })] }),
    ).toMatchObject({ on: true, payable: 0, blockers: ['date'] });
  });
});
