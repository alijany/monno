import { HotelStatus } from 'src/hotel/hotel.constants';
import { normalizeHotelName } from 'src/hotel/hotel.util.normalize';
import { TourHotelMatch, TourLocationResolution } from './tour.constants';
import { TourEntity } from './tour.entity';
import {
  TourHotelMatchService,
  isVagueHotelText,
  titleNamesCity,
  withoutCitySuffix,
} from './tour.hotel-match.service';
import { TourVariantEntity } from './tour-variant.entity';

const KISH = 702;

/** Catalog rows by normalized name, as `findExactInCity` returns them. */
type Catalog = Record<string, { id: number; status: HotelStatus }[]>;

function build(catalog: Catalog = {}, cityNames = ['کیش', 'kish']) {
  const hotels = {
    findExactInCity: jest.fn(async (_city: number, names: string[]) => {
      const found = new Map<string, unknown[]>();
      for (const name of names)
        if (catalog[name]) found.set(name, catalog[name]);
      return found;
    }),
  };
  const locations = { cityNames: jest.fn(async () => cityNames) };
  const em = {
    getReference: jest.fn((_entity: unknown, id: number) => ({ id })),
  };
  const service = new TourHotelMatchService(
    {} as never,
    hotels as never,
    locations as never,
  );
  const match = async (
    tour: Partial<TourEntity>,
    names: (string | undefined)[],
  ) => {
    const options = names.map(
      (hotelName) => ({ hotelName } as TourVariantEntity),
    );
    await service.matchOptions(tour as TourEntity, options, em as never);
    return options;
  };
  return { match, hotels };
}

const kishTour: Partial<TourEntity> = {
  title: 'تور کیش ۳ شب',
  destination: 'کیش',
  destinationResolution: TourLocationResolution.RESOLVED,
  destinationCity: { id: KISH } as never,
};

describe('isVagueHotelText', () => {
  it.each(['هتل ۴ ستاره', '5* hotel', 'هتل های 3 و 4 ستاره', 'ستاره'])(
    'treats a star class as no property: %s',
    (text) => expect(isVagueHotelText(normalizeHotelName(text))).toBe(true),
  );

  it.each(['هتل ترنج یا مشابه', 'Hotel TBA', 'هتل نامشخص'])(
    'treats an undecided property as vague: %s',
    (text) => expect(isVagueHotelText(normalizeHotelName(text))).toBe(true),
  );

  it.each(['هتل ترنج', 'Marina Park', 'هتل پنج ستاره ترنج'])(
    'keeps a named property: %s',
    (text) => expect(isVagueHotelText(normalizeHotelName(text))).toBe(false),
  );
});

describe('titleNamesCity', () => {
  it('finds the city as whole words only', () => {
    expect(titleNamesCity('تور کیش ۳ شب', ['کیش'])).toBe(true);
    expect(titleNamesCity('تور وان 3 شب', ['خوی'])).toBe(false);
    expect(titleNamesCity('تور کاروان مشهد', ['وان'])).toBe(false);
    expect(titleNamesCity('Bandar Abbas tour', ['bandar abbas'])).toBe(true);
  });
});

describe('TourHotelMatchService.matchOptions', () => {
  it('uses the shorter name for suggestions without linking it before approval', async () => {
    const source = normalizeHotelName('هتل ترنج کیش');
    expect(withoutCitySuffix(source, ['کیش'])).toBe('ترنج');
    expect(withoutCitySuffix('بندرعباس', ['عباس'])).toBe('بندرعباس');
    const { match } = build({
      ترنج: [{ id: 41, status: HotelStatus.APPROVED }],
    });
    const [option] = await match(kishTour, ['هتل ترنج کیش']);
    expect(option.hotel).toBeUndefined();
    expect(option.hotelMatch).toBe(TourHotelMatch.NOT_FOUND);
  });

  it('links one approved hotel matched by a reviewed alias in the city', async () => {
    const { match, hotels } = build({
      ترنج: [{ id: 41, status: HotelStatus.APPROVED }],
    });

    const [option] = await match(kishTour, ['هتل ترنج']);

    expect(hotels.findExactInCity).toHaveBeenCalledWith(
      KISH,
      ['ترنج'],
      expect.anything(),
    );
    expect(option.hotel).toEqual({ id: 41 });
    expect(option.hotelMatch).toBe(TourHotelMatch.MATCHED);
    // The source text stays what the agency's site printed.
    expect(option.hotelName).toBe('هتل ترنج');
  });

  it('reports each reason an option stays unlinked', async () => {
    const { match } = build({
      مریم: [
        { id: 1, status: HotelStatus.APPROVED },
        { id: 2, status: HotelStatus.APPROVED },
      ],
      'سان رایز': [{ id: 3, status: HotelStatus.PENDING }],
    });

    const options = await match(kishTour, [
      undefined,
      'هتل ۴ ستاره',
      'مریم',
      'سان رایز',
      'هلیا',
    ]);

    expect(options.map((option) => option.hotelMatch)).toEqual([
      TourHotelMatch.HOTEL_MISSING,
      TourHotelMatch.HOTEL_VAGUE,
      TourHotelMatch.HOTEL_AMBIGUOUS,
      TourHotelMatch.PENDING_ONLY,
      TourHotelMatch.NOT_FOUND,
    ]);
    expect(options.every((option) => !option.hotel)).toBe(true);
  });

  it('never looks a hotel up without a trusted city', async () => {
    const { match, hotels } = build(
      { ترنج: [{ id: 41, status: HotelStatus.APPROVED }] },
      ['مسقط', 'muscat'],
    );

    const cases: [Partial<TourEntity>, TourHotelMatch][] = [
      [
        {
          ...kishTour,
          destinationResolution: TourLocationResolution.AMBIGUOUS,
        },
        TourHotelMatch.CITY_AMBIGUOUS,
      ],
      [
        {
          ...kishTour,
          destinationResolution: TourLocationResolution.UNMATCHED,
        },
        TourHotelMatch.CITY_UNKNOWN,
      ],
      // A whole country: the hotel could be in any of its cities.
      [
        { ...kishTour, destinationCity: undefined },
        TourHotelMatch.CITY_UNCONFIRMED,
      ],
      // A Maldives tour whose destination is the Muscat stopover.
      [
        { ...kishTour, title: 'آفر تور مالدیو' },
        TourHotelMatch.CITY_UNCONFIRMED,
      ],
    ];
    for (const [tour, reason] of cases) {
      const [option] = await match(tour, ['ترنج']);
      expect(option.hotelMatch).toBe(reason);
      expect(option.hotel).toBeUndefined();
    }
    expect(hotels.findExactInCity).not.toHaveBeenCalled();
  });
});
