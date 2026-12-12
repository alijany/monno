import type { TourFreshness } from '@/libs/format/format.tour';
import type {
  PublicTour,
  PublicTourLanguage,
  PublicToursResponse,
} from './tours.types';

/**
 * Local-only mock data for the public tour surface.
 *
 * Turned on with `NEXT_PUBLIC_MOCK_TOURS=true` in `apps/pwa/.env` and ignored
 * in production builds (`tours.config.mock.ts`), so the homepage and tour
 * pages can be designed and reviewed without a crawler, database, or agency
 * data. Only the reads are mocked: requests, bookings and city suggestions
 * still call the real API.
 *
 * Everything here is fictional — agencies, phone numbers, prices — and the
 * dates are relative to "now" so the listing never goes stale. Images are
 * hotlinked from Unsplash, the way real tour images are hotlinked from agency
 * sites; a few tours have none on purpose, to exercise the fallback.
 */
const photo = (id: string) =>
  `https://images.unsplash.com/photo-${id}?w=900&q=70&auto=format&fit=crop`;

const IMG = {
  istanbulGalata: photo('1524231757912-21f4fe3a7200'),
  istanbulBlueMosque: photo('1541432901042-2d8bd64b4a9b'),
  istanbulDusk: photo('1527838832700-5059252407fa'),
  dubai: photo('1512453979798-5ea266f8880c'),
  paris: photo('1502602898657-3e91760cbb34'),
  parisDay: photo('1570939274717-7eda259b50ed'),
  bali: photo('1537996194471-e657df975ab4'),
  maldives: photo('1514282401047-d79a71a590e8'),
  bangkok: photo('1508009603885-50cf7c579365'),
  tbilisi: photo('1565008576549-57569a49371d'),
  kualaLumpur: photo('1596422846543-75c6fc197f07'),
  rome: photo('1552832230-c0197dd311b5'),
  phuketBay: photo('1589394815804-964ed0be2eb5'),
  phuketBeach: photo('1506929562872-bb421503ef21'),
  phuketBoats: photo('1504214208698-ea1916a2195a'),
  barcelona: photo('1583422409516-2895a77efded'),
  madrid: photo('1539037116277-4db20889f2d4'),
};

const DAY = 86_400_000;
const NOW = Date.now();
const inDays = (days: number) => new Date(NOW + days * DAY).toISOString();
const agoHours = (hours: number) =>
  new Date(NOW - hours * 3_600_000).toISOString();

const fresh = (hours: number): TourFreshness => ({
  basis: 'agency',
  updatedAt: agoHours(hours),
});
const stale = (hours: number): TourFreshness => ({
  basis: 'source',
  state: 'stale',
  lastObservedAt: agoHours(hours),
});

const AGENCIES = {
  aseman: { name: 'آسمان‌آبی سفر', phone: '+982100000001', instagram: 'asemanabi.safar' },
  naghsh: { name: 'نقش‌جهان گشت', phone: '+983100000002' },
  parastoo: { name: 'پرستو پرواز', phone: '+982100000003', instagram: 'parastoo.parvaz' },
  sepideh: { name: 'سپیده سیر', phone: '+985100000004' },
  bluesky: { name: 'Blue Sky Travel', phone: '+982100000001', instagram: 'bluesky.travel' },
  silkroad: { name: 'Silk Road Tours', phone: '+982100000005' },
} as const;

interface Place {
  cityId: number;
  nameEn: string;
  nameFa: string;
}

const PLACES = {
  istanbul: { cityId: 900_001, nameEn: 'Istanbul', nameFa: 'استانبول' },
  dubai: { cityId: 900_002, nameEn: 'Dubai', nameFa: 'دبی' },
  paris: { cityId: 900_003, nameEn: 'Paris', nameFa: 'پاریس' },
  bali: { cityId: 900_004, nameEn: 'Bali', nameFa: 'بالی' },
  male: { cityId: 900_005, nameEn: 'Maldives', nameFa: 'مالدیو' },
  bangkok: { cityId: 900_006, nameEn: 'Bangkok', nameFa: 'بانکوک' },
  tbilisi: { cityId: 900_007, nameEn: 'Tbilisi', nameFa: 'تفلیس' },
  kualaLumpur: { cityId: 900_008, nameEn: 'Kuala Lumpur', nameFa: 'کوالالامپور' },
  rome: { cityId: 900_009, nameEn: 'Rome', nameFa: 'رم' },
  phuket: { cityId: 900_010, nameEn: 'Phuket', nameFa: 'پوکت' },
  barcelona: { cityId: 900_011, nameEn: 'Barcelona', nameFa: 'بارسلونا' },
  antalya: { cityId: 900_012, nameEn: 'Antalya', nameFa: 'آنتالیا' },
} satisfies Record<string, Place>;

interface Seed {
  id: number;
  lang: PublicTourLanguage;
  place: Place;
  title: string;
  origin: string;
  nights: number;
  departIn: number;
  price?: number;
  priceTo?: number;
  hotelName?: string;
  hotelStars?: number;
  variants?: Array<{ hotelName: string; hotelStars: number; price: number }>;
  images?: string[];
  agency: PublicTour['agency'];
  soldOut?: boolean;
  /** Later dates, after `departIn`; the first date's own state is `first`. */
  first?: { soldOut?: boolean; seatsLeft?: number };
  moreDates?: Array<{ departIn: number; soldOut?: boolean; seatsLeft?: number }>;
  /** Index into `variants` of the one full hotel. */
  fullVariant?: number;
  /** The agency announced no date. */
  undated?: boolean;
  freshness?: TourFreshness;
  bookable?: boolean;
  services?: string[];
  flightType?: string;
}

const FA_SERVICES = ['بلیت رفت و برگشت', 'ترانسفر فرودگاهی', 'صبحانه', 'بیمهٔ مسافرتی', 'لیدر فارسی‌زبان'];
const EN_SERVICES = ['Return flights', 'Airport transfers', 'Daily breakfast', 'Travel insurance', 'English-speaking guide'];

const SEEDS: Seed[] = [
  // ── Persian listing ───────────────────────────────────────────────────────
  {
    id: 900_101, lang: 'fa', place: PLACES.istanbul, title: 'تور استانبول ویژهٔ پاییز — هتل در تکسیم',
    origin: 'تهران', nights: 4, departIn: 9, price: 28_500_000, priceTo: 46_900_000,
    variants: [
      { hotelName: 'Taksim Square Hotel', hotelStars: 4, price: 28_500_000 },
      { hotelName: 'Elite World Grand', hotelStars: 5, price: 39_800_000 },
      { hotelName: 'Swissôtel The Bosphorus', hotelStars: 5, price: 46_900_000 },
    ],
    images: [IMG.istanbulGalata, IMG.istanbulBlueMosque, IMG.istanbulDusk],
    agency: AGENCIES.aseman, bookable: true, flightType: 'پرواز چارتر',
    first: { soldOut: true }, moreDates: [{ departIn: 16, seatsLeft: 3 }, { departIn: 23 }],
    fullVariant: 1,
  },
  {
    id: 900_102, lang: 'fa', place: PLACES.dubai, title: 'تور دبی با گشت صحرا و کروز شبانه',
    origin: 'تهران', nights: 5, departIn: 14, price: 34_200_000,
    hotelName: 'Rove Downtown', hotelStars: 4, images: [IMG.dubai],
    agency: AGENCIES.parastoo, bookable: true, flightType: 'پرواز سیستمی',
  },
  {
    id: 900_103, lang: 'fa', place: PLACES.bali, title: 'ماه عسل در بالی — ویلای استخردار',
    origin: 'تهران', nights: 8, departIn: 32, price: 98_000_000, priceTo: 132_000_000,
    variants: [
      { hotelName: 'Alaya Resort Ubud', hotelStars: 5, price: 98_000_000 },
      { hotelName: 'The Kayon Jungle Resort', hotelStars: 5, price: 132_000_000 },
    ],
    images: [IMG.bali], agency: AGENCIES.naghsh,
  },
  {
    id: 900_104, lang: 'fa', place: PLACES.male, title: 'تور مالدیو — ویلای روی آب، تمام‌وعده',
    origin: 'تهران', nights: 6, departIn: 40, price: 245_000_000,
    hotelName: 'Sun Siyam Iru Fushi', hotelStars: 5, images: [IMG.maldives],
    agency: AGENCIES.aseman, soldOut: true,
  },
  {
    id: 900_105, lang: 'fa', place: PLACES.bangkok, title: 'تور ترکیبی بانکوک و پاتایا',
    origin: 'تهران', nights: 7, departIn: 18, price: 52_400_000,
    hotelName: 'Amara Bangkok', hotelStars: 4, images: [IMG.bangkok],
    agency: AGENCIES.sepideh,
  },
  {
    id: 900_106, lang: 'fa', place: PLACES.tbilisi, title: 'تور زمینی تفلیس با اتوبوس VIP',
    origin: 'تبریز', nights: 3, departIn: 6, price: 12_900_000,
    hotelName: 'Iota Hotel', hotelStars: 4, images: [IMG.tbilisi],
    agency: AGENCIES.parastoo, bookable: true, flightType: 'زمینی',
    first: { seatsLeft: 2 },
  },
  {
    id: 900_107, lang: 'fa', place: PLACES.kualaLumpur, title: 'تور مالزی — کوالالامپور و لنکاوی',
    origin: 'تهران', nights: 7, departIn: 25, price: 61_000_000, priceTo: 74_500_000,
    variants: [
      { hotelName: 'Pullman KLCC', hotelStars: 5, price: 61_000_000 },
      { hotelName: 'Traders Hotel', hotelStars: 5, price: 74_500_000 },
    ],
    images: [IMG.kualaLumpur], agency: AGENCIES.naghsh,
  },
  {
    id: 900_108, lang: 'fa', place: PLACES.paris, title: 'تور پاریس — نوروز ۱۴۰۶',
    origin: 'تهران', nights: 6, departIn: 70, price: 189_000_000,
    hotelName: 'Pullman Paris Tour Eiffel', hotelStars: 4, images: [IMG.paris, IMG.parisDay],
    agency: AGENCIES.aseman,
  },
  {
    id: 900_109, lang: 'fa', place: PLACES.rome, title: 'تور ایتالیا — رم، فلورانس و ونیز',
    origin: 'تهران', nights: 9, departIn: 55, price: 215_000_000,
    images: [IMG.rome], agency: AGENCIES.sepideh,
    freshness: stale(24 * 12),
  },
  {
    id: 900_110, lang: 'fa', place: PLACES.phuket, title: 'تور پوکت — گشت جزایر فی‌فی',
    origin: 'مشهد', nights: 7, departIn: 21, price: 49_900_000,
    hotelName: 'Novotel Phuket Resort', hotelStars: 4,
    images: [IMG.phuketBay, IMG.phuketBeach, IMG.phuketBoats], agency: AGENCIES.parastoo,
  },
  {
    id: 900_111, lang: 'fa', place: PLACES.barcelona, title: 'تور اسپانیا — بارسلونا و مادرید',
    origin: 'تهران', nights: 8, departIn: 48,
    images: [IMG.barcelona, IMG.madrid], agency: AGENCIES.naghsh,
  },
  {
    id: 900_112, lang: 'fa', place: PLACES.antalya, title: 'تور آنتالیا — هتل‌های الترا آل',
    origin: 'شیراز', nights: 6, departIn: 12, price: 31_700_000, priceTo: 58_000_000,
    variants: [
      { hotelName: 'Crystal Admiral Resort', hotelStars: 5, price: 31_700_000 },
      { hotelName: 'Titanic Deluxe Lara', hotelStars: 5, price: 58_000_000 },
    ],
    agency: AGENCIES.sepideh, bookable: true,
  },
  {
    id: 900_113, lang: 'fa', place: PLACES.istanbul, title: 'تور اقتصادی استانبول — سه شب',
    origin: 'تهران', nights: 3, departIn: 4, price: 19_800_000,
    hotelName: 'Grand Gulsoy', hotelStars: 3, images: [IMG.istanbulBlueMosque],
    agency: AGENCIES.parastoo,
  },
  {
    id: 900_114, lang: 'fa', place: PLACES.dubai, title: 'تور دبی ویژهٔ خرید — فستیوال زمستانی',
    origin: 'اصفهان', nights: 4, departIn: 36, price: 29_900_000,
    agency: AGENCIES.aseman, undated: true,
  },
  // ── English listing ───────────────────────────────────────────────────────
  {
    id: 900_201, lang: 'en', place: PLACES.istanbul, title: 'Istanbul autumn escape — Taksim hotels',
    origin: 'Tehran', nights: 4, departIn: 9, price: 28_500_000,
    hotelName: 'Taksim Square Hotel', hotelStars: 4,
    images: [IMG.istanbulDusk, IMG.istanbulGalata], agency: AGENCIES.bluesky, bookable: true,
  },
  {
    id: 900_202, lang: 'en', place: PLACES.dubai, title: 'Dubai city break with desert safari',
    origin: 'Tehran', nights: 5, departIn: 14, price: 34_200_000,
    hotelName: 'Rove Downtown', hotelStars: 4, images: [IMG.dubai], agency: AGENCIES.silkroad,
  },
  {
    id: 900_203, lang: 'en', place: PLACES.bali, title: 'Bali honeymoon — private pool villa',
    origin: 'Tehran', nights: 8, departIn: 32, price: 98_000_000,
    images: [IMG.bali], agency: AGENCIES.bluesky,
  },
  {
    id: 900_204, lang: 'en', place: PLACES.male, title: 'Maldives overwater villa, all inclusive',
    origin: 'Tehran', nights: 6, departIn: 40, price: 245_000_000,
    images: [IMG.maldives], agency: AGENCIES.silkroad, soldOut: true,
  },
  {
    id: 900_205, lang: 'en', place: PLACES.phuket, title: 'Phuket and Phi Phi islands',
    origin: 'Tehran', nights: 7, departIn: 21, price: 49_900_000,
    images: [IMG.phuketBoats, IMG.phuketBay], agency: AGENCIES.bluesky,
  },
  {
    id: 900_206, lang: 'en', place: PLACES.rome, title: 'Italy highlights — Rome, Florence, Venice',
    origin: 'Tehran', nights: 9, departIn: 55,
    images: [IMG.rome], agency: AGENCIES.silkroad, freshness: stale(24 * 10),
  },
];

function toTour(seed: Seed): PublicTour {
  const dates = (departIn: number) =>
    seed.undated
      ? {}
      : {
          departureDate: inDays(departIn),
          returnDate: inDays(departIn + seed.nights),
        };
  const soldOut = seed.soldOut ?? false;
  const freshness = seed.freshness ?? fresh((seed.id % 7) * 5 + 2);

  return {
    id: seed.id,
    bookable: seed.bookable ?? false,
    title: seed.title,
    contentLanguage: seed.lang,
    destination: seed.lang === 'fa' ? seed.place.nameFa : seed.place.nameEn,
    origin: seed.origin,
    place: seed.place,
    nights: seed.nights,
    hotelName: seed.hotelName,
    hotelStars: seed.hotelStars,
    flightType: seed.flightType,
    services: seed.lang === 'fa' ? FA_SERVICES : EN_SERVICES,
    images: seed.images,
    ...dates(seed.departIn),
    departures: [
      { id: seed.id, ...dates(seed.departIn), soldOut, ...seed.first },
      ...(seed.moreDates ?? []).map(({ departIn, ...state }, index) => ({
        id: seed.id * 100 + index,
        ...dates(departIn),
        soldOut,
        ...state,
      })),
    ],
    priceAmount: seed.price,
    priceToAmount: seed.priceTo,
    priceCurrency: 'IRT',
    priceBasis: 'per_person',
    soldOut,
    freshness,
    variants: (seed.variants ?? []).map((variant, index) => ({
      id: seed.id * 10 + index,
      hotelName: variant.hotelName,
      hotelStars: variant.hotelStars,
      priceAmount: variant.price,
      priceCurrency: 'IRT',
      priceBasis: 'per_person',
      soldOut: index === seed.fullVariant,
    })),
    agency: seed.agency,
  };
}

export const MOCK_TOURS: PublicTour[] = SEEDS.map(toTour);

export function findMockTour(id: string | number): PublicTour | null {
  return MOCK_TOURS.find((tour) => String(tour.id) === String(id)) ?? null;
}

/**
 * Answers the same paths the public API does, so callers keep their real
 * SWR keys: `/public/tours?…` for the listing and `/public/tours/:id`.
 * Filtering mirrors the API: one language, upcoming only, sold-out last.
 */
export async function fetchMockPublicTours<T>(path: string): Promise<T> {
  await new Promise((resolve) => setTimeout(resolve, 250));
  const url = new URL(path, 'http://mock.local');
  const detail = url.pathname.match(/^\/public\/tours\/(\d+)$/);

  if (detail) {
    const tour = findMockTour(detail[1]);
    if (!tour) throw new Error('Mock tour not found');
    return tour as T;
  }

  const params = url.searchParams;
  const language = params.get('language');
  const text = params.get('destination')?.trim().toLowerCase();
  const cityId = params.get('destinationCityId');
  const countryId = params.get('destinationCountryId');
  const departureTo = params.get('departureTo');
  const limit = Number(params.get('limit') ?? 12);
  const offset = Number(params.get('offset') ?? 0);

  const matches = MOCK_TOURS.filter((tour) => {
    if (language && tour.contentLanguage !== language) return false;
    if (cityId && String(tour.place?.cityId) !== cityId) return false;
    if (countryId && String(tour.place?.countryId) !== countryId) return false;
    if (text) {
      const haystack = [tour.destination, tour.place?.nameEn, tour.place?.nameFa, tour.title]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(text)) return false;
    }
    if (departureTo && tour.departureDate && tour.departureDate > departureTo) {
      return false;
    }
    return true;
  }).sort(
    (a, b) =>
      Number(a.soldOut) - Number(b.soldOut) ||
      (a.departureDate ?? '').localeCompare(b.departureDate ?? ''),
  );

  const response: PublicToursResponse = {
    items: matches.slice(offset, offset + limit),
    total: matches.length,
  };
  return response as T;
}
