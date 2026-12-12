import { AGENCY_PERMISSIONS_KEY } from 'src/agency/decorators/require-agency-permission.decorator';
import { AgencyChannelType } from 'src/agency/agency.constants';
import { AgencyPermission } from 'src/agency/agency.permissions';
import { TourPriceBasis, TourSourceStatus } from '../tour.constants';
import { TourEntity } from '../tour.entity';
import { TourMeController } from '../tour.me.controller';
import { toMyTour } from './my-tour.dto';

const variant = (overrides: Record<string, unknown>) => ({
  id: 1,
  hotelName: 'Hotel',
  priceCurrency: 'IRT',
  priceBasis: TourPriceBasis.UNKNOWN,
  soldOut: false,
  sourceStatus: TourSourceStatus.ACTIVE,
  ...overrides,
});

const tour = (overrides: Record<string, unknown> = {}) =>
  ({
    id: 7,
    channel: AgencyChannelType.WEBSITE,
    title: 'Kish',
    priceCurrency: 'IRT',
    priceBasis: TourPriceBasis.PER_PERSON,
    priceAmount: 10_000_000,
    sourceStatus: TourSourceStatus.ACTIVE,
    sourceSeenAt: new Date('2026-11-10T08:00:00.000Z'),
    updated_at: new Date('2026-11-10T09:00:00.000Z'),
    images: [],
    variants: { getItems: () => [] },
    departures: { getItems: () => [] },
    ...overrides,
  } as unknown as TourEntity);

const project = (entity: TourEntity, held = new Map<number, number>()) =>
  toMyTour(entity, true, undefined, held);

describe('toMyTour reference facts', () => {
  it('gives every option its own flight, price and currency — never the tour’s', () => {
    const projected = project(
      tour({
        flightType: 'charter',
        variants: {
          getItems: () => [
            variant({
              id: 1,
              hotelName: 'Sea View',
              flightType: 'system',
              priceAmount: 12_000_000,
              priceBasis: TourPriceBasis.PER_PERSON,
            }),
            variant({
              id: 2,
              hotelName: 'Dubai Plaza',
              priceAmount: 900,
              priceCurrency: 'USD',
              priceBasis: TourPriceBasis.PER_ROOM,
            }),
            variant({ id: 3, hotelName: 'No price yet' }),
          ],
        },
      }),
    );

    expect(projected.variants).toEqual([
      expect.objectContaining({
        hotelName: 'Sea View',
        flightType: 'system',
        priceAmount: 12_000_000,
        priceBasis: TourPriceBasis.PER_PERSON,
      }),
      expect.objectContaining({
        hotelName: 'Dubai Plaza',
        priceAmount: 900,
        priceCurrency: 'USD',
        priceBasis: TourPriceBasis.PER_ROOM,
      }),
      // A basis is the one fact an option inherits: the agency states it
      // once for the whole tour (docs/engine/tour-variants-and-pricing.md §10).
      expect.objectContaining({
        hotelName: 'No price yet',
        priceBasis: TourPriceBasis.PER_PERSON,
      }),
    ]);
    // Absent stays absent: no option inherits the tour's flight or price.
    expect(projected.variants[1].flightType).toBeUndefined();
    expect(projected.variants[2].priceAmount).toBeUndefined();
  });

  it('exposes stated services and keeps "none stated" distinct from an empty list', () => {
    expect(project(tour({ services: ['Visa', 'Insurance'] })).services).toEqual(
      ['Visa', 'Insurance'],
    );
    expect(project(tour({ services: [] })).services).toBeUndefined();
    expect(project(tour()).services).toBeUndefined();
  });

  it('keeps the source observation time on a reread tour', () => {
    expect(project(tour()).freshness).toMatchObject({
      basis: 'source',
      lastObservedAt: '2026-11-10T08:00:00.000Z',
    });
  });
});

describe('toMyTour capacity', () => {
  const departure = (id: number, overrides: Record<string, unknown> = {}) => ({
    id,
    departureDate: new Date(`2099-01-${id}T00:00:00Z`),
    sourceStatus: TourSourceStatus.ACTIVE,
    soldOut: false,
    ...overrides,
  });

  it('tells a date marked full from one whose counted seats ran out', () => {
    const projected = project(
      tour({
        departures: {
          getItems: () => [
            departure(11, { soldOut: true }),
            departure(12, { seatCapacity: 4 }),
            departure(13, { seatCapacity: 4 }),
          ],
        },
      }),
      new Map([
        [12, 4],
        [13, 1],
      ]),
    );

    expect(projected.soldOut).toBe(false);
    expect(projected.departures).toMatchObject([
      { id: 11, markedSoldOut: true, soldOut: true, remaining: null },
      { id: 12, markedSoldOut: false, soldOut: true, remaining: 0 },
      { id: 13, markedSoldOut: false, soldOut: false, remaining: 3 },
    ]);
  });

  it('is sold out once every hotel option is', () => {
    const full = { departures: { getItems: () => [departure(11)] } };
    const options = (...soldOut: boolean[]) => ({
      variants: {
        getItems: () => soldOut.map((value) => variant({ soldOut: value })),
      },
    });
    expect(project(tour({ ...full, ...options(true, false) })).soldOut).toBe(
      false,
    );
    expect(project(tour({ ...full, ...options(true, true) })).soldOut).toBe(
      true,
    );
  });
});

describe('GET /tours/me/:id', () => {
  it('asks for agency read, not tour write', () => {
    const required = Reflect.getMetadata(
      AGENCY_PERMISSIONS_KEY,
      TourMeController.prototype.detail,
    );
    expect(required).toEqual([AgencyPermission.AGENCY_READ]);
  });
});
