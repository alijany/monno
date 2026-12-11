import {
  TourCapacityStatus,
  TourPriceBasis,
  TourSourceStatus,
} from 'src/tour/tour.constants';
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
  capacityStatus: TourCapacityStatus.UNKNOWN,
  ...overrides,
});

function readiness({
  variants = [] as Partial<TourVariantEntity>[],
  departures = [] as Partial<TourDepartureEntity>[],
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
          option({ capacityStatus: TourCapacityStatus.FILLED }),
          option({ priceCurrency: 'USD' }),
        ],
      }),
    ).toEqual({
      on: true,
      choices: 4,
      payable: 1,
      blockers: ['basis', 'rate', 'filled'],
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

  it('needs a quote when every upcoming date is filled', () => {
    expect(
      readiness({
        variants: [option()],
        departures: [
          {
            departureDate: new Date('2099-01-01T00:00:00Z'),
            sourceStatus: TourSourceStatus.ACTIVE,
            capacityStatus: TourCapacityStatus.FILLED,
          },
        ],
      }),
    ).toMatchObject({ choices: 1, payable: 0, blockers: ['filled'] });
  });
});
