'use client';

import { HotelPicker } from '@/components/hotels/hotels.component.hotel-picker';
import {
  addOnPayload,
  NO_ADD_ON,
  PriceAddOn,
  PriceCurrencyFields,
} from '@/components/tour-price/tour-price.component.currency-fields';
import { CitySelect } from '@/components/locations/locations.component.city-select';
import { BUSINESS_TIME_ZONE } from '@/i18n/i18n.config';
import { addOnText } from '@/libs/format/format.tour';
import { useCurrencyFormatter } from '@/libs/format/format.util';
import { LocationCity } from '@/libs/locations/locations.types';
import { locationDisplayName } from '@/libs/locations/locations.util';
import { cn } from '@/libs/style/style.util.helpers';
import { Button, CurrencyInput, Input, Modal } from '@/ui/atoms';
import { Calendar } from '@/ui/molecules';
import { TZDate } from '@date-fns/tz';
import {
  IconAlertTriangle,
  IconCalendarEvent,
  IconChevronLeft,
  IconChevronRight,
  IconInfoCircle,
  IconPencil,
  IconPlus,
  IconTrash,
  IconX,
} from '@tabler/icons-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { toast } from 'react-toastify';
import {
  deleteTourImage,
  useCreateMyTour,
  uploadTourImage,
  useUpdateMyTour,
} from './my-tours.api';
import { PendingImage, TourImageManager } from './my-tours.component.images';
import { useMyTourFormat } from './my-tours.format';
import {
  CatalogHotel,
  MyTour,
  MyTourPayload,
  priceBasisValues,
  TOUR_IMAGE_MAX_BYTES,
  TOUR_IMAGE_MAX_COUNT,
  tourImageProblem,
  TourPriceBasis,
} from './my-tours.types';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';

const selectClass =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500';

/** Stable ids, so every label points at its own field (see `VariantEditor`). */
const FIELD = {
  origin: 'tour-origin',
  destination: 'tour-destination',
  nights: 'tour-nights',
  flightType: 'tour-flight-type',
  departures: 'tour-departures',
  sourceUrl: 'tour-source-url',
  price: 'tour-price',
  title: 'tour-title',
} as const;

const STEPS = ['basics', 'package', 'review'] as const;

/** The step that holds each part of a tour, for opening the form at it. */
export type MyTourFormStep = 0 | 1 | 2;
export const FORM_STEP = { basics: 0, package: 1, review: 2 } as const;

const DAY_MS = 24 * 60 * 60 * 1000;

interface FormState {
  title: string;
  /**
   * Whether the agency has typed a title of its own. Until it has, the field
   * shows a suggestion built from the destination and trip length, so the
   * title never goes stale while those are still being changed.
   */
  titleEdited: boolean;
  sourceUrl: string;
  flightType: string;
  nights: string;
  /** Every day the tour leaves on, soonest first; one per day. */
  departures: Date[];
  priceAmount: number | null;
  /** One currency and one add-on for the whole tour, every option included. */
  priceCurrency: string;
  priceAddOn: PriceAddOn;
  priceBasis: TourPriceBasis;
}

/** An option row while it is being edited; `key` only exists to render a list. */
interface VariantRow {
  key: number;
  /** The catalog hotel this option offers, when one is selected. */
  hotel: CatalogHotel | null;
  /** The option's saved text; a new selection's is decided by the server. */
  hotelName: string;
  hotelStars: string;
  roomBasis: string;
  priceAmount: number | null;
}

type AccommodationMode = 'none' | 'single' | 'multiple';

/** What went wrong, and which field the agency has to go back to. */
interface Problem {
  message: string;
  fieldId?: string;
}

let variantRowSeq = 0;

const emptyVariantRow = (): VariantRow => ({
  key: variantRowSeq++,
  hotel: null,
  hotelName: '',
  hotelStars: '',
  roomBasis: '',
  priceAmount: null,
});

const toVariantRows = (tour?: MyTour): VariantRow[] =>
  (tour?.variants ?? []).map((variant) => ({
    key: variantRowSeq++,
    hotel: variant.hotel ?? null,
    hotelName: variant.hotelName ?? '',
    hotelStars: variant.hotelStars != null ? String(variant.hotelStars) : '',
    roomBasis: variant.roomBasis ?? '',
    priceAmount: variant.priceAmount ?? null,
  }));

/** A row is a real option only once it names a hotel or a room type. */
const isRealVariant = (row: VariantRow) =>
  !!row.hotel || !!row.hotelName.trim() || !!row.roomBasis.trim();

const emptyForm: FormState = {
  title: '',
  titleEdited: false,
  sourceUrl: '',
  flightType: '',
  nights: '',
  departures: [],
  priceAmount: null,
  priceCurrency: 'IRT',
  priceAddOn: NO_ADD_ON,
  priceBasis: 'per_person',
};

const toDate = (iso?: string): Date | undefined => {
  if (!iso) return undefined;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? undefined : date;
};

/** Whole nights between two stored days, for a tour saved without a count. */
const nightsBetween = (departure?: string, returning?: string) => {
  const from = toDate(departure);
  const to = toDate(returning);
  if (!from || !to) return undefined;
  const nights = Math.round((to.getTime() - from.getTime()) / DAY_MS);
  return nights >= 0 ? nights : undefined;
};

const fromTour = (tour: MyTour): FormState => {
  // A tour saved before it had departure rows still has its one date.
  const departures = tour.departures.length
    ? tour.departures
    : tour.departureDate
    ? [{ departureDate: tour.departureDate, returnDate: tour.returnDate }]
    : [];
  const nights =
    tour.nights ??
    nightsBetween(departures[0]?.departureDate, departures[0]?.returnDate);

  return {
    title: tour.title ?? '',
    titleEdited: !!tour.title?.trim(),
    sourceUrl: tour.sourceUrl ?? '',
    flightType: tour.flightType ?? '',
    nights: nights != null ? String(nights) : '',
    departures: departures.flatMap((departure) => {
      const date = toDate(departure.departureDate);
      return date ? [date] : [];
    }),
    priceAmount: tour.priceAmount ?? null,
    priceCurrency: tour.priceCurrency || 'IRT',
    priceAddOn: tour.priceAddOnCurrency
      ? { amount: tour.priceAddOnAmount ?? null, currency: tour.priceAddOnCurrency }
      : NO_ADD_ON,
    priceBasis: tour.priceBasis,
  };
};

/** A duplicate is a new run of the same tour, not a second reference to the old row. */
const fromTemplate = (tour: MyTour): FormState => ({
  ...fromTour(tour),
  sourceUrl: '',
  departures: [],
});

const accommodationFor = (tour?: MyTour): AccommodationMode => {
  const count = tour?.variants.length ?? 0;
  if (count > 1) return 'multiple';
  if (count === 1 || tour?.hotelName?.trim()) return 'single';
  return 'none';
};

const optionRowsFor = (tour?: MyTour): VariantRow[] => {
  const rows = toVariantRows(tour);
  if (rows.length) return rows;
  if (tour?.hotelName?.trim()) {
    return [
      {
        ...emptyVariantRow(),
        hotelName: tour.hotelName,
        hotelStars: tour.hotelStars != null ? String(tour.hotelStars) : '',
        priceAmount: tour.priceAmount ?? null,
      },
    ];
  }
  return [];
};

/**
 * A picked day, as the instant the server should store for it.
 *
 * A tour departs on a *date*, not at a moment, so the day is read in the
 * agency's own timezone and pinned to midnight UTC — otherwise a browser three
 * hours behind Tehran turns «۲۴ مرداد» into the day before on the way out.
 */
function toBusinessDayIso(date: Date): string {
  const local = TZDate.tz(BUSINESS_TIME_ZONE, date.getTime());
  return new Date(
    Date.UTC(local.getFullYear(), local.getMonth(), local.getDate()),
  ).toISOString();
}

/** Same normalisation, for comparing two picked days. */
const dayValue = (date: Date) => new Date(toBusinessDayIso(date)).getTime();

/** One entry per day, soonest first — the calendar hands back picking order. */
const sortedDays = (dates: Date[]) =>
  [...new Map(dates.map((date) => [dayValue(date), date] as const))]
    .sort(([a], [b]) => a - b)
    .map(([, date]) => date);

/**
 * The return a departure implies: the same business day plus the trip's
 * nights. Every date of one tour is the same trip, so the length is stated
 * once rather than a return being picked for each.
 */
const returnIso = (departure: Date, nights: number | undefined) =>
  nights == null
    ? undefined
    : new Date(dayValue(departure) + nights * DAY_MS).toISOString();

/**
 * Everything the agency could have changed, in one comparable string. Photos on
 * an existing tour are absent on purpose: those upload as they are picked, so
 * they are already saved and closing loses nothing.
 */
const snapshot = (
  form: FormState,
  cityId: number | null,
  originCityId: number | null,
  accommodation: AccommodationMode,
  variants: VariantRow[],
  pendingCount: number,
) =>
  JSON.stringify([
    { ...form, departures: form.departures.map(dayValue) },
    cityId,
    originCityId,
    accommodation,
    variants.map((row) => [
      row.hotel?.id,
      row.hotelName,
      row.hotelStars,
      row.roomBasis,
      row.priceAmount,
    ]),
    pendingCount,
  ]);

/**
 * Manual tour entry and editing by the agency itself (E1-6 / E4-4).
 *
 * One form for adding, editing and duplicating, because "add" and "fix a typo"
 * are the same act to an agency. Only hand-entered tours reach the edit path: a
 * crawled row is re-derived on every run, so the tour page offers no edit button
 * for one and the server refuses it besides.
 *
 * The three steps follow how an agency describes a tour out loud: where and
 * when, then where travellers stay and what it costs, then a last look at
 * exactly what will be published. That last look is built from the request
 * the save button sends, so it can never show a value the save would drop.
 *
 * Photos behave differently from every other field on purpose: they are their
 * own endpoints, so editing uploads and deletes as it goes, while creating holds
 * the picked files until there is a tour to attach them to.
 *
 * What this form never touches is capacity — the tour's or an option's. That is
 * the agency's on every tour of theirs and has its own button on the tour page, so
 * a price correction here can't overwrite a «پر شد» set yesterday.
 */
export function MyTourFormModal({
  isOpen,
  tour,
  template,
  publishesImmediately,
  initialStep = 0,
  onClose,
  onSaved,
  onCreated,
}: {
  isOpen: boolean;
  /** Present when editing; absent when adding. */
  tour?: MyTour;
  /** Present when creating a new manual tour from an existing tour. */
  template?: MyTour;
  /** Whether saving a new row makes it public immediately. */
  publishesImmediately?: boolean;
  /** Where the form opens — an edit link on the tour page goes to its part. */
  initialStep?: MyTourFormStep;
  onClose: () => void;
  onSaved: () => void;
  /** After a new tour (or a duplicate) is stored and its photos uploaded. */
  onCreated?: (tour: MyTour) => void;
}) {
  const t = useTranslations('dashboard.myTours.form');
  const tBasis = useTranslations('dashboard.myTours.priceBasis');
  const errorMessage = useApiErrorMessage();
  const locale = useLocale();
  const fmt = useMyTourFormat();
  const format = useFormatter();
  const currencyName = useCurrencyFormatter();
  const [form, setForm] = useState<FormState>(emptyForm);
  const [city, setCity] = useState<LocationCity | null>(null);
  const [originCity, setOriginCity] = useState<LocationCity | null>(null);
  const [problem, setProblem] = useState<Problem>();
  /** Stored photos. Local, so an upload shows immediately without a list refetch. */
  const [images, setImages] = useState<string[]>([]);
  /** Picked before the tour exists — uploaded right after it is created. */
  const [pending, setPending] = useState<PendingImage[]>([]);
  const [isUploading, setUploading] = useState(false);
  const [variants, setVariants] = useState<VariantRow[]>([]);
  const [accommodation, setAccommodation] = useState<AccommodationMode>('none');
  const [step, setStep] = useState(0);
  const [isConfirmingDiscard, setConfirmingDiscard] = useState(false);
  /** What the form looked like when it opened — the baseline "dirty" measures. */
  const [openedWith, setOpenedWith] = useState('');
  const bodyRef = useRef<HTMLDivElement>(null);

  // Each step starts at its top: the body is one scroll container, and its
  // offset from a long hotel list otherwise opens the review halfway down.
  // A layout effect, so a field `fail` scrolls to next frame still wins.
  useLayoutEffect(() => {
    bodyRef.current?.scrollTo({ top: 0 });
  }, [step]);

  const sourceTour = tour ?? template;
  const visibleVariants =
    accommodation === 'single' ? variants.slice(0, 1) : variants;
  const realVariants =
    accommodation === 'none' ? [] : visibleVariants.filter(isRealVariant);
  const nights = form.nights === '' ? undefined : Number(form.nights);

  // What the tour reads as right now: a fresh pick, else what is saved.
  const originName = originCity
    ? locationDisplayName(originCity, locale)
    : sourceTour?.origin?.trim() || undefined;
  const destinationName = city
    ? locationDisplayName(city, locale)
    : sourceTour?.destination?.trim() || undefined;

  const suggestedTitle = destinationName
    ? t('suggestedTitle', { destination: destinationName, nights: nights ?? 0 })
    : '';
  const title = form.titleEdited ? form.title : suggestedTitle;

  /**
   * Once an option carries a price the tour's own price is no longer a field —
   * it is the min→max range over the options, derived server-side by the same
   * rule the crawl uses. The input it replaces gives way to a statement of
   * what the tour will cost, so the substitution is visible rather than being a
   * field that quietly emptied itself.
   */
  const optionPrices = realVariants.flatMap((row) =>
    row.priceAmount != null ? [row.priceAmount] : [],
  );
  const priceIsDerived = optionPrices.length > 0;
  const hasPrice =
    priceIsDerived || (accommodation === 'none' && form.priceAmount != null);

  /** The request the save button sends — and what the review step shows. */
  const payload: MyTourPayload = {
    // Null is deliberate on edit: clearing the input removes an earlier URL.
    sourceUrl: normalizeTourUrl(form.sourceUrl),
    title: title.trim() || undefined,
    // Send the picked city's id *and* its name: the id is the structured
    // fact, the name keeps the tour readable wherever the raw text is shown.
    // Unpicked on an edit sends neither, so the saved place stays as it was.
    destinationCityId:
      city?.id ?? (!tour ? template?.destinationCityId : undefined),
    destination: city
      ? locationDisplayName(city, locale)
      : !tour
      ? template?.destination
      : undefined,
    originCityId:
      originCity?.id ?? (!tour ? template?.originCityId : undefined),
    origin: originCity
      ? locationDisplayName(originCity, locale)
      : !tour
      ? template?.origin
      : undefined,
    flightType: form.flightType.trim() || undefined,
    nights,
    departures: form.departures.map((departure) => ({
      departureDate: toBusinessDayIso(departure),
      returnDate: returnIso(departure, nights),
    })),
    // A price the options already decide must not also be sent as a field:
    // the server would derive it back over the top. Its *basis* goes with it
    // — "per person" describing an amount nobody stated would be published as
    // a fact the agency never gave.
    priceAmount:
      accommodation === 'none' && form.priceAmount != null
        ? form.priceAmount
        : undefined,
    priceBasis: hasPrice ? form.priceBasis : undefined,
    // The options are priced in these too (`withTourCurrency` server-side).
    // An add-on without a price to add to would be a price nobody stated.
    priceCurrency: form.priceCurrency,
    ...addOnPayload(hasPrice ? form.priceAddOn : NO_ADD_ON),
    hotelName: undefined,
    hotelStars: undefined,
    // A tour the agency just described is a tour they are confirming.
    capacityStatus: tour ? undefined : 'available',
    // Sent as a complete set — including `[]`, which is how the agency
    // removes the last option and goes back to a single-price tour.
    variants: realVariants.map((row) => ({
      hotelId: row.hotel?.id,
      hotelName: row.hotelName.trim() || undefined,
      hotelStars: row.hotelStars ? Number(row.hotelStars) : undefined,
      roomBasis: row.roomBasis.trim() || undefined,
      priceAmount: row.priceAmount ?? undefined,
    })),
  };

  /** "+ ۱۴۹٬۹۰۰٬۰۰۰ تومان" after the main amount, when the price is mixed. */
  const addOnSuffix =
    payload.priceAddOnAmount != null && payload.priceAddOnCurrency
      ? ` ${addOnText({
          amount: format.number(payload.priceAddOnAmount, 'integer'),
          currency: currencyName(payload.priceAddOnCurrency),
        })}`
      : '';
  const derivedPrice = priceIsDerived
    ? fmt.range(
        Math.min(...optionPrices),
        Math.max(...optionPrices),
        form.priceCurrency,
      ) + addOnSuffix
    : undefined;
  const statedPrice =
    payload.priceAmount != null
      ? fmt.amount(payload.priceAmount, payload.priceCurrency) + addOnSuffix
      : derivedPrice;

  const create = useCreateMyTour();
  const update = useUpdateMyTour(tour?.id ?? 0);
  const isSaving = create.isLoading || update.isLoading;

  const isDirty =
    snapshot(
      form,
      city?.id ?? null,
      originCity?.id ?? null,
      accommodation,
      variants,
      pending.length,
    ) !== openedWith;

  // Reset on open, and key the effect on the tour so switching rows in the list
  // can never leave the previous tour's half-typed values behind.
  useEffect(() => {
    if (!isOpen) return;
    const source = tour ?? template;
    const next = tour
      ? fromTour(tour)
      : template
      ? fromTemplate(template)
      : emptyForm;
    const nextAccommodation = accommodationFor(source);
    setForm(next);
    setCity(null);
    setOriginCity(null);
    setProblem(undefined);
    // A duplicate deliberately does not alias the original row's stored or
    // crawled gallery. The agency chooses photos for the new departure.
    setImages(tour?.images ?? []);
    setPending([]);
    const rows = optionRowsFor(source);
    setVariants(rows);
    setAccommodation(nextAccommodation);
    setStep(initialStep);
    setConfirmingDiscard(false);
    setOpenedWith(snapshot(next, null, null, nextAccommodation, rows, 0));
  }, [initialStep, isOpen, template, tour]);

  /**
   * A preview's blob URL is released at each of the three points it stops being
   * shown — dropped, uploaded, or the modal closed. Doing it here rather than in
   * an effect keeps it out of a state updater, where React may run it twice.
   */
  const close = () => {
    pending.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    setPending([]);
    setConfirmingDiscard(false);
    onClose();
  };

  /**
   * Escape, the backdrop and «انصراف» all land here. A form with something in it
   * asks first: on a phone the backdrop is most of the screen, and losing a tour
   * you just typed to a stray tap is not a recoverable mistake.
   */
  const requestClose = () => {
    if (isDirty && !isSaving) {
      setConfirmingDiscard(true);
      return;
    }
    close();
  };

  const set = (patch: Partial<FormState>) =>
    setForm((current) => ({ ...current, ...patch }));

  const setVariant = (key: number, patch: Partial<VariantRow>) =>
    setVariants((current) =>
      current.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    );

  /**
   * Switching how the tour is accommodated keeps the price already typed: a
   * single price moves into the first option, and the first priced option
   * becomes the single price on the way back. Dropping it silently was how a
   * tour came to be published with no price while the review still showed one.
   */
  const chooseAccommodation = (mode: AccommodationMode) => {
    if (mode === accommodation) return;
    let rows = variants;
    if (mode === 'single' && rows.length === 0) rows = [emptyVariantRow()];
    if (mode === 'multiple' && rows.length < 2) {
      rows = [
        ...rows,
        ...Array.from({ length: 2 - rows.length }, () => emptyVariantRow()),
      ];
    }
    if (
      accommodation === 'none' &&
      form.priceAmount != null &&
      rows[0]?.priceAmount == null
    ) {
      rows = [{ ...rows[0], priceAmount: form.priceAmount }, ...rows.slice(1)];
    }
    if (mode === 'none' && form.priceAmount == null) {
      const priced = visibleVariants.find((row) => row.priceAmount != null);
      if (priced) set({ priceAmount: priced.priceAmount });
    }
    setVariants(rows);
    setAccommodation(mode);
  };

  /** Says what is wrong *where* it is wrong, and takes the agency there. */
  const fail = (message: string, fieldId?: string) => {
    setProblem({ message, fieldId });
    if (!fieldId) return;
    requestAnimationFrame(() => {
      const field = document.getElementById(fieldId);
      field?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      field?.focus({ preventScroll: true });
    });
  };

  /** The first thing in a step that stops the save, and the field to fix. */
  const stepProblem = (index: number): Problem | undefined => {
    if (
      index === 0 &&
      form.sourceUrl.trim() &&
      !normalizeTourUrl(form.sourceUrl)
    ) {
      return { message: t('errors.invalidUrl'), fieldId: FIELD.sourceUrl };
    }
    // An accommodation choice with no hotel in it would save as "no hotel"
    // while the agency believes they listed one.
    if (index === 1 && accommodation !== 'none' && !realVariants.length) {
      return {
        message: t('errors.needHotel'),
        fieldId: visibleVariants[0]
          ? `variant-${visibleVariants[0].key}-hotel`
          : undefined,
      };
    }
    // A tour with neither a destination nor a name is a row nobody can find
    // again — the one thing worth blocking. Everything else may stay unknown.
    if (index === 2 && !destinationName && !title.trim()) {
      return { message: t('errors.needDestinationOrTitle'), fieldId: FIELD.title };
    }
    return undefined;
  };

  const goTo = (index: number) => {
    setProblem(undefined);
    setStep(index);
  };

  const nextStep = () => {
    setProblem(undefined);
    const found = stepProblem(step);
    if (found) {
      fail(found.message, found.fieldId);
      return;
    }
    setStep((current) => Math.min(current + 1, STEPS.length - 1));
  };

  const imageProblemMessage = (code: ReturnType<typeof tourImageProblem>) =>
    code === 'tooMany'
      ? t('images.tooMany', { count: TOUR_IMAGE_MAX_COUNT })
      : code === 'tooLarge'
      ? t('images.tooLarge', { size: TOUR_IMAGE_MAX_BYTES / (1024 * 1024) })
      : t('images.badType');

  /**
   * On an existing tour a picked file uploads straight away — it is its own act
   * and the agency should see it land. On a new one there is nothing to attach
   * to yet, so it waits for the save below.
   */
  const pickImages = async (files: FileList | null) => {
    const picked = Array.from(files ?? []);
    if (!picked.length) return;

    for (const file of picked) {
      const already = images.length + (tour ? 0 : pending.length);
      const code = tourImageProblem(file, already);
      if (code) {
        toast.error(imageProblemMessage(code));
        continue;
      }

      if (!tour) {
        setPending((current) => [
          ...current,
          { file, previewUrl: URL.createObjectURL(file) },
        ]);
        continue;
      }

      setUploading(true);
      try {
        const { tour: saved } = await uploadTourImage(tour.id, file);
        setImages(saved.images);
        onSaved();
      } catch (caught) {
        toast.error(errorMessage(caught, t('images.uploadFailed')));
      } finally {
        setUploading(false);
      }
    }
  };

  const removeImage = async (url: string) => {
    if (!tour) return;

    setUploading(true);
    try {
      const { tour: saved } = await deleteTourImage(tour.id, url);
      setImages(saved.images);
      onSaved();
    } catch (caught) {
      toast.error(errorMessage(caught, t('images.deleteFailed')));
    } finally {
      setUploading(false);
    }
  };

  const removePending = (previewUrl: string) => {
    URL.revokeObjectURL(previewUrl);
    setPending((current) =>
      current.filter((item) => item.previewUrl !== previewUrl),
    );
  };

  /**
   * Photos picked before the tour existed, uploaded once it does. Sequential
   * rather than parallel: the server caps the count, and racing uploads past a
   * cap produces failures that are pure noise to the agency.
   *
   * A failure here does not fail the save — the tour is already stored, and
   * saying which photo didn't make it is more useful than pretending the whole
   * thing went wrong.
   */
  const uploadPending = async (tourId: number) => {
    for (const item of pending) {
      try {
        await uploadTourImage(tourId, item.file);
      } catch (caught) {
        toast.error(
          t('images.pendingFailed', {
            name: item.file.name,
            reason: errorMessage(caught, t('errors.unknown')),
          }),
        );
      }
      URL.revokeObjectURL(item.previewUrl);
    }
  };

  const submit = async () => {
    setProblem(undefined);
    for (const index of STEPS.keys()) {
      const found = stepProblem(index);
      if (found) {
        setStep(index);
        fail(found.message, found.fieldId);
        return;
      }
    }

    let created: { tour: MyTour } | undefined;
    try {
      if (tour) {
        await update.submit(payload);
        toast.success(t('updated'));
      } else {
        created = await create.submit(payload);
        toast.success(t('created'));
        if (created?.tour && pending.length) {
          await uploadPending(created.tour.id);
        }
      }
      onSaved();
      close();
      if (created?.tour) onCreated?.(created.tour);
    } catch (caught) {
      fail(errorMessage(caught, t('errors.saveFailed')));
    }
  };

  const fieldError = (id: string) =>
    problem?.fieldId === id ? problem.message : undefined;

  const notStated = t('review.notStated');
  const reviewDepartures = payload.departures ?? [];
  const firstDeparture = reviewDepartures[0]
    ? format.dateTime(
        new Date(reviewDepartures[0].departureDate),
        'dayMonthWeekday',
      )
    : undefined;
  const reviewBasis =
    payload.priceBasis && payload.priceBasis !== 'unknown'
      ? tBasis(payload.priceBasis)
      : undefined;
  const reviewHotels = realVariants.map(
    (row) => row.hotelName.trim() || row.roomBasis.trim(),
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={requestClose}
      className="bg-white lg:min-w-[680px]"
    >
      <div className="flex max-h-[85vh] flex-col">
        <header className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2 className="font-bold text-slate-900">
            {tour
              ? t('editTitle')
              : template
              ? t('duplicateTitle')
              : t('createTitle')}
          </h2>
          <button
            type="button"
            onClick={requestClose}
            aria-label={t('close')}
            className="flex size-11 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-50 hover:text-slate-600"
          >
            <IconX className="size-5" />
          </button>
        </header>

        <nav
          aria-label={t('stepsLabel')}
          className="border-b border-slate-100 px-5 py-3"
        >
          <ol className="grid grid-cols-3 gap-2">
            {STEPS.map((key, index) => (
              <li key={key}>
                <button
                  type="button"
                  aria-current={step === index ? 'step' : undefined}
                  onClick={() => goTo(index)}
                  className={cn(
                    'flex min-h-11 w-full items-center gap-2 rounded-xl px-2 py-2 text-start text-xs font-medium transition-colors duration-200',
                    step === index
                      ? 'bg-primary-50 text-primary-700'
                      : 'text-slate-500 hover:bg-slate-50',
                  )}
                >
                  <span
                    className={cn(
                      'flex size-5 shrink-0 items-center justify-center rounded-full text-[11px]',
                      step === index
                        ? 'bg-primary text-primary-ink'
                        : 'bg-slate-100',
                    )}
                  >
                    {format.number(index + 1)}
                  </span>
                  <span className="truncate">{t(`steps.${key}`)}</span>
                </button>
              </li>
            ))}
          </ol>
        </nav>

        <div
          ref={bodyRef}
          className="min-h-[420px] grow space-y-4 overflow-auto px-5 py-4"
        >
          {step === 0 && (
            <>
              <StepIntro title={t('basicsTitle')} hint={t('requiredHint')} />

              <div className="grid gap-3 sm:grid-cols-2">
                <CityField
                  id={FIELD.origin}
                  label={t('origin')}
                  value={originCity}
                  onChange={setOriginCity}
                  placeholder={t('originPlaceholder')}
                  current={
                    sourceTour?.origin
                      ? t('currentOrigin', { name: sourceTour.origin })
                      : undefined
                  }
                />
                <CityField
                  id={FIELD.destination}
                  label={t('destination')}
                  value={city}
                  onChange={setCity}
                  placeholder={t('destinationPlaceholder')}
                  current={
                    sourceTour?.destination
                      ? t('currentDestination', {
                          name: sourceTour.destination,
                        })
                      : undefined
                  }
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  packageId={FIELD.nights}
                  label={t('nights')}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={365}
                  dir="ltr"
                  value={form.nights}
                  onChange={(event) => set({ nights: event.target.value })}
                />
                <Input
                  packageId={FIELD.flightType}
                  label={t('flightType')}
                  value={form.flightType}
                  onChange={(event) => set({ flightType: event.target.value })}
                  placeholder={t('flightTypePlaceholder')}
                />
              </div>

              <DepartureDates
                id={FIELD.departures}
                dates={form.departures}
                nights={nights}
                onChange={(departures) => set({ departures })}
              />

              <details
                open={form.sourceUrl ? true : undefined}
                className="rounded-2xl border border-slate-100 px-4 py-3"
              >
                <summary className="cursor-pointer text-sm font-medium text-slate-700">
                  {t('moreDetails')}
                </summary>
                <div className="mt-3">
                  <Input
                    packageId={FIELD.sourceUrl}
                    label={t('sourceUrl')}
                    type="url"
                    dir="ltr"
                    value={form.sourceUrl}
                    error={fieldError(FIELD.sourceUrl)}
                    onChange={(event) => set({ sourceUrl: event.target.value })}
                    placeholder="https://example.com/tours/kish"
                  />
                </div>
              </details>
            </>
          )}

          {step === 1 && (
            <>
              <StepIntro title={t('packageTitle')} hint={t('packageHint')} />

              <AccommodationPicker
                value={accommodation}
                onChange={chooseAccommodation}
              />

              {/* What the amounts are in and for comes before the amounts. */}
              <PriceCurrencyFields
                idPrefix="tour-price"
                currency={form.priceCurrency}
                addOn={form.priceAddOn}
                onChange={({ currency, addOn }) =>
                  set({ priceCurrency: currency, priceAddOn: addOn })
                }
                addOnHint={
                  accommodation === 'none' ? undefined : t('addOnEveryOption')
                }
              />

              <div>
                <label
                  htmlFor="tour-price-basis"
                  className="mb-2 block font-medium text-slate-700"
                >
                  {t('priceBasisQuestion')}
                </label>
                <select
                  id="tour-price-basis"
                  className={selectClass}
                  value={form.priceBasis}
                  onChange={(event) =>
                    set({ priceBasis: event.target.value as TourPriceBasis })
                  }
                >
                  {priceBasisValues.map((value) => (
                    <option key={value} value={value}>
                      {tBasis(value)}
                    </option>
                  ))}
                </select>
              </div>

              {accommodation === 'none' ? (
                <CurrencyInput
                  packageId={FIELD.price}
                  label={t('price')}
                  value={form.priceAmount}
                  onValueChange={(priceAmount) => set({ priceAmount })}
                />
              ) : (
                <VariantEditor
                  rows={visibleVariants}
                  destinationCityId={
                    city?.id ?? sourceTour?.destinationCityId
                  }
                  destinationCity={city}
                  allowMultiple={accommodation === 'multiple'}
                  hotelError={
                    problem?.message === t('errors.needHotel')
                      ? problem.message
                      : undefined
                  }
                  onAdd={() =>
                    setVariants((current) => [...current, emptyVariantRow()])
                  }
                  onChange={setVariant}
                  onRemove={(key) =>
                    setVariants((current) =>
                      current.filter((row) => row.key !== key),
                    )
                  }
                />
              )}

              {derivedPrice && (
                <p className="rounded-2xl bg-slate-50 px-4 py-3 text-xs leading-6 text-slate-600">
                  <span className="block text-slate-500">
                    {t('priceFromOptions')}
                  </span>
                  <span className="font-bold text-slate-800">
                    {t('priceDerived', { value: derivedPrice })}
                  </span>
                </p>
              )}
            </>
          )}

          {step === 2 && (
            <>
              <StepIntro
                title={t('reviewTitle')}
                hint={template ? t('duplicatePhotoNote') : t('reviewHint')}
              />

              <div>
                <Input
                  packageId={FIELD.title}
                  label={t('titleLabel')}
                  value={title}
                  error={fieldError(FIELD.title)}
                  onChange={(event) =>
                    set({ title: event.target.value, titleEdited: true })
                  }
                  placeholder={t('titlePlaceholder')}
                />
                {!form.titleEdited && suggestedTitle && (
                  <p className="mt-1.5 text-xs text-slate-500">
                    {t('titleSuggested')}
                  </p>
                )}
              </div>

              <TourImageManager
                images={images}
                pending={pending}
                isBusy={isUploading}
                onPick={pickImages}
                onRemoveImage={removeImage}
                onRemovePending={removePending}
              />

              <ReviewGroup
                title={t('review.trip')}
                editLabel={t('review.edit')}
                editAria={t('review.editGroup', { group: t('review.trip') })}
                onEdit={() => goTo(0)}
              >
                <ReviewFact label={t('review.route')}>
                  {originName && destinationName
                    ? t('review.routeValue', {
                        origin: originName,
                        destination: destinationName,
                      })
                    : destinationName ?? originName ?? notStated}
                </ReviewFact>
                <ReviewFact label={t('review.dates')}>
                  {!firstDeparture
                    ? notStated
                    : reviewDepartures.length > 1
                    ? t('review.moreDates', {
                        date: firstDeparture,
                        count: reviewDepartures.length - 1,
                      })
                    : firstDeparture}
                </ReviewFact>
                <ReviewFact label={t('review.nights')}>
                  {nights != null
                    ? t('review.nightsValue', { count: nights })
                    : notStated}
                </ReviewFact>
                <ReviewFact label={t('review.transport')}>
                  {payload.flightType ?? notStated}
                </ReviewFact>
              </ReviewGroup>

              <ReviewGroup
                title={t('review.package')}
                editLabel={t('review.edit')}
                editAria={t('review.editGroup', { group: t('review.package') })}
                onEdit={() => goTo(1)}
              >
                <ReviewFact label={t('review.accommodation')}>
                  {accommodation === 'none'
                    ? t('accommodation.none')
                    : reviewHotels.length
                    ? format.list(reviewHotels)
                    : notStated}
                </ReviewFact>
                <ReviewFact label={t('review.price')}>
                  {statedPrice
                    ? reviewBasis
                      ? t('review.priceWithBasis', {
                          price: statedPrice,
                          basis: reviewBasis,
                        })
                      : statedPrice
                    : notStated}
                </ReviewFact>
              </ReviewGroup>

              <p className="flex items-start gap-2 rounded-2xl bg-slate-50 px-4 py-3 text-xs leading-6 text-slate-500">
                <IconInfoCircle className="mt-0.5 size-4 shrink-0 text-slate-400" />
                {publishesImmediately ? t('publishNowNote') : t('publishNote')}
              </p>
            </>
          )}
        </div>

        {/* Anything that stops the save lives with the button that failed, where
            it cannot scroll out of sight. Field-level problems say it again next
            to the field itself, which is where the fix happens. */}
        {problem && !problem.fieldId && (
          <p
            role="alert"
            className="flex items-start gap-2 border-t border-red-100 bg-red-50 px-5 py-3 text-sm text-red-700"
          >
            <IconAlertTriangle className="mt-0.5 size-4 shrink-0" />
            {problem.message}
          </p>
        )}

        {isConfirmingDiscard ? (
          <footer className="border-t border-slate-100 bg-amber-50/60 px-5 py-4">
            <p className="text-sm font-medium text-slate-800">
              {t('discard.title')}
            </p>
            <p className="mt-0.5 text-xs text-slate-600">{t('discard.body')}</p>
            <div className="mt-3 flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => setConfirmingDiscard(false)}
              >
                {t('discard.cancel')}
              </Button>
              <Button onClick={close}>{t('discard.confirm')}</Button>
            </div>
          </footer>
        ) : (
          <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-5 py-4">
            <Button variant="outline" onClick={requestClose}>
              {t('cancel')}
            </Button>
            <div className="flex gap-2">
              {step > 0 && (
                <Button
                  variant="outline"
                  onClick={() => goTo(step - 1)}
                  className="gap-1.5"
                >
                  <IconChevronLeft className="size-4 rtl:rotate-180" />
                  {t('back')}
                </Button>
              )}
              {step < STEPS.length - 1 ? (
                <Button onClick={nextStep} className="gap-1.5">
                  {t('continue')}
                  <IconChevronRight className="size-4 rtl:rotate-180" />
                </Button>
              ) : (
                <Button onClick={submit} disabled={isSaving}>
                  {isSaving
                    ? t('saving')
                    : tour
                    ? t('save')
                    : publishesImmediately
                    ? t('saveAndPublish')
                    : t('create')}
                </Button>
              )}
            </div>
          </footer>
        )}
      </div>
    </Modal>
  );
}

function StepIntro({ title, hint }: { title: string; hint: string }) {
  return (
    <div>
      <h3 className="font-semibold text-slate-900">{title}</h3>
      <p className="mt-1 text-xs leading-6 text-slate-500">{hint}</p>
    </div>
  );
}

/** A city picker with its label, and what is saved now when editing. */
function CityField({
  id,
  label,
  value,
  onChange,
  placeholder,
  current,
}: {
  id: string;
  label: string;
  value: LocationCity | null;
  onChange: (city: LocationCity | null) => void;
  placeholder: string;
  /** The saved place, shown until the agency picks another. */
  current?: string;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-2 block font-medium text-slate-700">
        {label}
      </label>
      <CitySelect
        inputId={id}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
      />
      {current && !value && (
        <p className="mt-1.5 text-xs text-slate-500">{current}</p>
      )}
    </div>
  );
}

/**
 * Every day the tour leaves on, picked on one calendar.
 *
 * Several dates rather than a single from–to range: an agency runs the same
 * tour on many days, and each date it lists here is a departure travellers can
 * book on its own, with its own seats (the same rows a crawled multi-date tour
 * has). The return is not picked per date — the trip length is stated once
 * above and each return follows from it.
 *
 * The calendar expands in place rather than floating: the form is a scrolling
 * sheet on a phone, and a popover inside one is a clipping problem.
 */
function DepartureDates({
  id,
  dates,
  nights,
  onChange,
}: {
  id: string;
  dates: Date[];
  nights?: number;
  onChange: (dates: Date[]) => void;
}) {
  const t = useTranslations('dashboard.myTours.form.departures');
  const format = useFormatter();
  const [isOpen, setOpen] = useState(false);

  return (
    <fieldset aria-describedby={`${id}-hint`}>
      <legend className="font-medium text-slate-700">{t('label')}</legend>
      <p id={`${id}-hint`} className="mt-1 text-xs leading-6 text-slate-500">
        {t('hint')}
      </p>

      {dates.length > 0 && (
        <ul className="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-200">
          {dates.map((date) => {
            const label = format.dateTime(date, 'dayMonthWeekday');
            const returning = returnIso(date, nights);
            return (
              <li
                key={dayValue(date)}
                className="flex items-center gap-3 py-1 pe-1 ps-3"
              >
                <IconCalendarEvent className="size-4 shrink-0 text-slate-400" />
                <div className="min-w-0 grow py-1">
                  <p className="text-sm font-medium text-slate-700">{label}</p>
                  {returning && (
                    <p className="text-xs text-slate-500">
                      {t('returns', {
                        date: format.dateTime(new Date(returning), 'dayMonth'),
                      })}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  aria-label={t('remove', { date: label })}
                  onClick={() =>
                    onChange(
                      dates.filter((other) => dayValue(other) !== dayValue(date)),
                    )
                  }
                  className="flex size-11 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-50 hover:text-slate-600"
                >
                  <IconX className="size-4" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {isOpen ? (
        <div className="mt-2 rounded-2xl border border-slate-200 p-3">
          <Calendar
            selectedDates={dates}
            onSelectDates={(next) => onChange(sortedDays(next))}
          />
          <div className="mt-3 flex justify-end">
            <Button size="sm" onClick={() => setOpen(false)}>
              {t('done')}
            </Button>
          </div>
        </div>
      ) : (
        <Button
          id={id}
          size="sm"
          variant="outline"
          onClick={() => setOpen(true)}
          className="mt-2 min-h-11 gap-1.5"
        >
          <IconPlus className="size-4" />
          {dates.length ? t('addMore') : t('add')}
        </Button>
      )}
    </fieldset>
  );
}

function ReviewGroup({
  title,
  editLabel,
  editAria,
  onEdit,
  children,
}: {
  title: string;
  editLabel: string;
  editAria: string;
  onEdit: () => void;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-slate-100 p-3">
      <div className="mb-1 flex items-center justify-between ps-1">
        <h4 className="text-sm font-semibold text-slate-800">{title}</h4>
        <button
          type="button"
          onClick={onEdit}
          aria-label={editAria}
          className="inline-flex min-h-11 items-center gap-1 rounded-lg px-3 text-xs font-medium text-primary-700 transition-colors duration-200 hover:bg-primary-50"
        >
          <IconPencil className="size-3.5" />
          {editLabel}
        </button>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">{children}</div>
    </section>
  );
}

function ReviewFact({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0 rounded-xl bg-slate-50 px-3 py-2.5">
      <p className="text-xs text-slate-400">{label}</p>
      <p className="mt-0.5 break-words font-medium text-slate-700">
        <bdi>{children}</bdi>
      </p>
    </div>
  );
}

function AccommodationPicker({
  value,
  onChange,
}: {
  value: AccommodationMode;
  onChange: (mode: AccommodationMode) => void;
}) {
  const t = useTranslations('dashboard.myTours.form.accommodation');

  return (
    <fieldset>
      <legend className="font-medium text-slate-700">{t('question')}</legend>
      <div className="mt-2 grid gap-2 sm:grid-cols-3">
        {(['none', 'single', 'multiple'] as const).map((mode) => (
          <button
            key={mode}
            type="button"
            aria-pressed={value === mode}
            onClick={() => onChange(mode)}
            className={cn(
              'min-h-11 rounded-xl border px-3 py-3 text-start text-sm font-medium transition-colors duration-200',
              value === mode
                ? 'border-primary bg-primary-50 text-primary-700'
                : 'border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50',
            )}
          >
            {t(mode)}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** Accepts the domain-first form agencies commonly paste, but stores a full URL. */
function normalizeTourUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  const candidate = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  try {
    const url = new URL(candidate);
    if (!['http:', 'https:'].includes(url.protocol)) return null;
    if (!url.hostname.includes('.') || url.username || url.password)
      return null;
    const normalized = url.toString();
    return normalized.length <= 255 ? normalized : null;
  } catch {
    return null;
  }
}

/**
 * The tour's hotel options.
 *
 * Once a row carries a price, the tour's price becomes the range over these —
 * the same rule the crawl applies, so a hand-entered multi-hotel tour and a
 * crawled one read identically in the listing.
 *
 * One row per option, kept short: the hotel, then stars, room and price on one
 * line, with the search hint said once above rather than under every row.
 *
 * Capacity is deliberately absent here: each option's «پر شد» lives on the tour
 * page, so correcting a price can never overwrite a confirmation.
 */
function VariantEditor({
  rows,
  destinationCityId,
  destinationCity,
  allowMultiple,
  hotelError,
  onAdd,
  onChange,
  onRemove,
}: {
  rows: VariantRow[];
  destinationCityId?: number;
  destinationCity: LocationCity | null;
  allowMultiple: boolean;
  /** Shown above the rows when the save found no hotel in any of them. */
  hotelError?: string;
  onAdd: () => void;
  onChange: (key: number, patch: Partial<VariantRow>) => void;
  onRemove: (key: number) => void;
}) {
  const t = useTranslations('dashboard.myTours.form.variants');
  const tPicker = useTranslations('common.hotelPicker');

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-medium text-slate-700">
            {allowMultiple ? t('title') : t('singleTitle')}
          </p>
          <p className="mt-0.5 text-xs leading-6 text-slate-500">
            {tPicker('hint')}
          </p>
        </div>
        {allowMultiple && (
          <Button
            size="sm"
            variant="outline"
            onClick={onAdd}
            className="min-h-11 shrink-0 gap-1.5"
          >
            <IconPlus className="size-4" />
            {t('add')}
          </Button>
        )}
      </div>

      {/* Above the rows, not under the first picker: focusing the picker opens
          its hotel list, which would cover a message placed beneath it. */}
      {hotelError && (
        <p role="alert" className="mt-2 text-sm text-red-600">
          {hotelError}
        </p>
      )}

      {rows.length > 0 && (
        <div className="mt-2 divide-y divide-slate-100 rounded-2xl border border-slate-200">
          {rows.map((row, index) => (
            <div key={row.key} className="space-y-2 p-3">
              {allowMultiple && (
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-slate-500">
                    {t('rowTitle', { index: index + 1 })}
                  </p>
                  {rows.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onRemove(row.key)}
                      aria-label={t('remove', { index: index + 1 })}
                      className="-my-2 flex size-11 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <IconTrash className="size-4" />
                    </button>
                  )}
                </div>
              )}

              <HotelPicker
                scope={{ kind: 'agency' }}
                inputId={`variant-${row.key}-hotel`}
                label={t('hotelName')}
                hotel={row.hotel}
                savedName={row.hotelName}
                destinationCityId={destinationCityId}
                destinationCity={destinationCity}
                hideHint
                onChange={(hotel) =>
                  onChange(row.key, {
                    hotel,
                    hotelName: hotel?.name ?? '',
                    hotelStars:
                      hotel?.stars != null
                        ? String(hotel.stars)
                        : row.hotelStars,
                  })
                }
              />

              {/* Every field carries its own id: the `Input` atom falls back to
                  the label text, which made all the labels in every row point
                  at the first row's fields. */}
              <div className="grid grid-cols-2 items-end gap-2 sm:grid-cols-[5rem_1fr_1fr]">
                <Input
                  packageId={`variant-${row.key}-stars`}
                  label={t('stars')}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={5}
                  dir="ltr"
                  value={row.hotelStars}
                  onChange={(event) =>
                    onChange(row.key, { hotelStars: event.target.value })
                  }
                />
                <Input
                  packageId={`variant-${row.key}-room`}
                  label={t('roomBasis')}
                  placeholder={t('roomBasisPlaceholder')}
                  value={row.roomBasis}
                  onChange={(event) =>
                    onChange(row.key, { roomBasis: event.target.value })
                  }
                />
                <CurrencyInput
                  packageId={`variant-${row.key}-price`}
                  label={t('price')}
                  value={row.priceAmount}
                  containerClassName="col-span-2 sm:col-span-1"
                  onValueChange={(priceAmount) =>
                    onChange(row.key, { priceAmount })
                  }
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
