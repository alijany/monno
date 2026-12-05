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
  IconPlus,
  IconTrash,
  IconX,
} from '@tabler/icons-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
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
  destination: 'tour-destination',
  title: 'tour-title',
  sourceUrl: 'tour-source-url',
  origin: 'tour-origin',
  flightType: 'tour-flight-type',
  departureDate: 'tour-departure-date',
  returnDate: 'tour-return-date',
  nights: 'tour-nights',
  price: 'tour-price',
} as const;

interface FormState {
  title: string;
  sourceUrl: string;
  origin: string;
  flightType: string;
  nights: string;
  departureDate?: Date;
  returnDate?: Date;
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
  sourceUrl: '',
  origin: '',
  flightType: '',
  nights: '',
  departureDate: undefined,
  returnDate: undefined,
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

const fromTour = (tour: MyTour): FormState => ({
  title: tour.title ?? '',
  sourceUrl: tour.sourceUrl ?? '',
  origin: tour.origin ?? '',
  flightType: tour.flightType ?? '',
  nights: tour.nights != null ? String(tour.nights) : '',
  departureDate: toDate(tour.departureDate),
  returnDate: toDate(tour.returnDate),
  priceAmount: tour.priceAmount ?? null,
  priceCurrency: tour.priceCurrency || 'IRT',
  priceAddOn: tour.priceAddOnCurrency
    ? { amount: tour.priceAddOnAmount ?? null, currency: tour.priceAddOnCurrency }
    : NO_ADD_ON,
  priceBasis: tour.priceBasis,
});

/** A duplicate is a new departure, not a second reference to the old row. */
const fromTemplate = (tour: MyTour): FormState => ({
  ...fromTour(tour),
  sourceUrl: '',
  departureDate: undefined,
  returnDate: undefined,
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
const dayValue = (date?: Date) =>
  date ? new Date(toBusinessDayIso(date)).getTime() : undefined;

/**
 * Everything the agency could have changed, in one comparable string. Photos on
 * an existing tour are absent on purpose: those upload as they are picked, so
 * they are already saved and closing loses nothing.
 */
const snapshot = (
  form: FormState,
  cityId: number | null,
  accommodation: AccommodationMode,
  variants: VariantRow[],
  pendingCount: number,
) =>
  JSON.stringify([
    {
      ...form,
      departureDate: dayValue(form.departureDate),
      returnDate: dayValue(form.returnDate),
    },
    cityId,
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
 * One form for both, because "add" and "fix a typo" are the same act to an
 * agency — the same choice `/dashboard/agency` already makes. Only hand-entered
 * tours reach the edit path: a crawled row is re-derived on every run, so the
 * card offers no edit button for one and the server refuses it besides.
 *
 * Photos behave differently from every other field on purpose: they are their
 * own endpoints, so editing uploads and deletes as it goes, while creating holds
 * the picked files until there is a tour to attach them to.
 *
 * What this form never touches is capacity — the tour's or an option's. That is
 * the agency's on every tour of theirs and has its own button on the card, so a
 * price correction here can't overwrite a «پر شد» set yesterday.
 */
export function MyTourFormModal({
  isOpen,
  tour,
  template,
  publishesImmediately,
  onClose,
  onSaved,
}: {
  isOpen: boolean;
  /** Present when editing; absent when adding. */
  tour?: MyTour;
  /** Present when creating a new manual tour from an existing tour. */
  template?: MyTour;
  /** Whether saving a new row makes it public immediately. */
  publishesImmediately?: boolean;
  onClose: () => void;
  onSaved: () => void;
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

  /**
   * Once an option carries a price the tour's own price is no longer a field —
   * it is the min→max range over the options, derived server-side by the same
   * rule the crawl uses. The three inputs it replaces give way to a statement of
   * what the tour will cost, so the substitution is visible rather than being a
   * row of fields that quietly emptied themselves.
   */
  const pricedVariants = variants.filter(
    (row) =>
      accommodation !== 'none' && isRealVariant(row) && row.priceAmount != null,
  );
  const priceIsDerived = pricedVariants.length > 0;
  const hasPrice =
    priceIsDerived || (accommodation === 'none' && form.priceAmount != null);
  /** "+ ۱۴۹٬۹۰۰٬۰۰۰ تومان" after the main amount, when the price is mixed. */
  const addOnSuffix =
    form.priceAddOn.amount != null && form.priceAddOn.currency
      ? ` ${addOnText({
          amount: format.number(form.priceAddOn.amount, 'integer'),
          currency: currencyName(form.priceAddOn.currency),
        })}`
      : '';
  const derivedPrice = priceIsDerived
    ? fmt.range(
        Math.min(...pricedVariants.map((row) => row.priceAmount!)),
        Math.max(...pricedVariants.map((row) => row.priceAmount!)),
        form.priceCurrency,
      ) + addOnSuffix
    : undefined;

  const create = useCreateMyTour();
  const update = useUpdateMyTour(tour?.id ?? 0);
  const isSaving = create.isLoading || update.isLoading;

  const isDirty =
    snapshot(
      form,
      city?.id ?? null,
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
    setProblem(undefined);
    // A duplicate deliberately does not alias the original row's stored or
    // crawled gallery. The agency chooses photos for the new departure.
    setImages(tour?.images ?? []);
    setPending([]);
    const rows = optionRowsFor(source);
    setVariants(rows);
    setAccommodation(nextAccommodation);
    setStep(0);
    setConfirmingDiscard(false);
    setOpenedWith(snapshot(next, null, nextAccommodation, rows, 0));
  }, [isOpen, template, tour]);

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

  const chooseAccommodation = (mode: AccommodationMode) => {
    setAccommodation(mode);
    if (mode === 'single' && variants.length === 0) {
      setVariants([emptyVariantRow()]);
    }
    if (mode === 'multiple' && variants.length < 2) {
      setVariants((current) => [
        ...current,
        ...Array.from({ length: 2 - current.length }, () => emptyVariantRow()),
      ]);
    }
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
            reason:
              errorMessage(caught, t('errors.unknown')),
          }),
        );
      }
      URL.revokeObjectURL(item.previewUrl);
    }
  };

  const submit = async () => {
    setProblem(undefined);

    // A tour with neither a destination nor a name is a row nobody can find
    // again — the one thing worth blocking. Everything else may stay unknown.
    if (
      !city &&
      !tour?.destination &&
      !template?.destination &&
      !form.title.trim()
    ) {
      fail(t('errors.needDestinationOrTitle'), FIELD.destination);
      setStep(0);
      return;
    }

    const departure = dayValue(form.departureDate);
    const returning = dayValue(form.returnDate);
    if (departure && returning && returning < departure) {
      fail(t('errors.returnBeforeDeparture'), FIELD.returnDate);
      setStep(0);
      return;
    }

    const sourceUrl = normalizeTourUrl(form.sourceUrl);
    if (form.sourceUrl.trim() && !sourceUrl) {
      fail(t('errors.invalidUrl'), FIELD.sourceUrl);
      setStep(0);
      return;
    }

    const payload: MyTourPayload = {
      // Null is deliberate on edit: clearing the input removes an earlier URL.
      sourceUrl,
      title: form.title.trim() || undefined,
      // Send the picked city's id *and* its name: the id is the structured
      // fact, the name keeps the tour readable wherever the raw text is shown.
      destinationCityId:
        city?.id ?? (!tour ? template?.destinationCityId : undefined),
      destination: city
        ? locationDisplayName(city, locale)
        : !tour
        ? template?.destination
        : undefined,
      origin: form.origin.trim() || undefined,
      flightType: form.flightType.trim() || undefined,
      nights: form.nights ? Number(form.nights) : undefined,
      departureDate: form.departureDate
        ? toBusinessDayIso(form.departureDate)
        : undefined,
      returnDate: form.returnDate
        ? toBusinessDayIso(form.returnDate)
        : undefined,
      // A price the options already decide must not also be sent as a field:
      // the server would derive it back over the top, and a stale number in the
      // request is a number someone will later swear they saw saved. Its *basis*
      // goes with it — "per person" describing an amount we just dropped would
      // be published as a fact the agency never stated.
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
      variants:
        accommodation === 'none'
          ? []
          : variants
              .slice(0, accommodation === 'single' ? 1 : undefined)
              .filter(isRealVariant)
              .map((row) => ({
                hotelId: row.hotel?.id,
                hotelName: row.hotelName.trim() || undefined,
                hotelStars: row.hotelStars ? Number(row.hotelStars) : undefined,
                roomBasis: row.roomBasis.trim() || undefined,
                priceAmount: row.priceAmount ?? undefined,
              })),
    };

    try {
      if (tour) {
        await update.submit(payload);
        toast.success(t('updated'));
      } else {
        const created = await create.submit(payload);
        toast.success(t('created'));
        if (created?.tour && pending.length) {
          await uploadPending(created.tour.id);
        }
      }
      onSaved();
      close();
    } catch (caught) {
      fail(errorMessage(caught, t('errors.saveFailed')));
    }
  };

  const fieldError = (id: string) =>
    problem?.fieldId === id ? problem.message : undefined;

  const sourceTour = tour ?? template;
  const visibleVariants =
    accommodation === 'single' ? variants.slice(0, 1) : variants;

  const nextStep = () => {
    setProblem(undefined);
    if (
      step === 0 &&
      !city &&
      !tour?.destination &&
      !template?.destination &&
      !form.title.trim()
    ) {
      fail(t('errors.needDestinationOrTitle'), FIELD.destination);
      return;
    }
    const departure = dayValue(form.departureDate);
    const returning = dayValue(form.returnDate);
    if (step === 0 && departure && returning && returning < departure) {
      fail(t('errors.returnBeforeDeparture'), FIELD.returnDate);
      return;
    }
    if (
      step === 0 &&
      form.sourceUrl.trim() &&
      !normalizeTourUrl(form.sourceUrl)
    ) {
      fail(t('errors.invalidUrl'), FIELD.sourceUrl);
      return;
    }
    setStep((current) => Math.min(current + 1, 2));
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={requestClose}
      className="bg-white lg:min-w-[680px]"
    >
      <div className="flex max-h-[85vh] flex-col">
        <header className="flex items-start justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="font-bold text-slate-900">
              {tour
                ? t('editTitle')
                : template
                ? t('duplicateTitle')
                : t('createTitle')}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {t('stepCount', { current: step + 1, total: 3 })}
            </p>
          </div>
          <button
            type="button"
            onClick={requestClose}
            aria-label={t('close')}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-50 hover:text-slate-600"
          >
            <IconX className="size-5" />
          </button>
        </header>

        <nav
          aria-label={t('stepsLabel')}
          className="border-b border-slate-100 px-5 py-3"
        >
          <ol className="grid grid-cols-3 gap-2">
            {(['basics', 'package', 'review'] as const).map((key, index) => (
              <li key={key}>
                <button
                  type="button"
                  aria-current={step === index ? 'step' : undefined}
                  onClick={() => setStep(index)}
                  className={cn(
                    'flex w-full items-center gap-2 rounded-xl px-2 py-2 text-start text-xs font-medium transition-colors',
                    step === index
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-500 hover:bg-slate-50',
                  )}
                >
                  <span
                    className={cn(
                      'flex size-5 shrink-0 items-center justify-center rounded-full text-[11px]',
                      step === index ? 'bg-white/20' : 'bg-slate-100',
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

        <div className="min-h-[420px] grow space-y-4 overflow-auto px-5 py-4">
          {step === 0 && (
            <>
              <div>
                <h3 className="font-semibold text-slate-900">
                  {t('basicsTitle')}
                </h3>
                <p className="mt-1 text-xs leading-6 text-slate-500">
                  {t('requiredHint')}
                </p>
              </div>

              <div>
                <label
                  htmlFor={FIELD.destination}
                  className="mb-2 block font-medium text-slate-700"
                >
                  {t('destination')}
                </label>
                <CitySelect
                  inputId={FIELD.destination}
                  value={city}
                  onChange={setCity}
                  placeholder={t('destinationPlaceholder')}
                  error={fieldError(FIELD.destination)}
                />
                {sourceTour?.destination && (
                  <p className="mt-1.5 text-xs text-slate-500">
                    {t('currentDestination', { name: sourceTour.destination })}
                  </p>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  packageId={FIELD.title}
                  label={t('titleLabel')}
                  value={form.title}
                  onChange={(event) => set({ title: event.target.value })}
                  placeholder={t('titlePlaceholder')}
                />
                <Input
                  packageId={FIELD.origin}
                  label={t('origin')}
                  value={form.origin}
                  onChange={(event) => set({ origin: event.target.value })}
                  placeholder={t('originPlaceholder')}
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <DateField
                  id={FIELD.departureDate}
                  label={t('departureDate')}
                  value={form.departureDate}
                  minDate={form.departureDate}
                  onChange={(departureDate) => set({ departureDate })}
                />
                <DateField
                  id={FIELD.returnDate}
                  label={t('returnDate')}
                  value={form.returnDate}
                  minDate={form.returnDate ?? form.departureDate}
                  error={fieldError(FIELD.returnDate)}
                  onChange={(returnDate) => set({ returnDate })}
                />
              </div>

              <Input
                packageId={FIELD.nights}
                label={t('nights')}
                type="number"
                min={0}
                dir="ltr"
                value={form.nights}
                onChange={(event) => set({ nights: event.target.value })}
              />

              <details className="rounded-2xl border border-slate-100 px-4 py-3">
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
              <div>
                <h3 className="font-semibold text-slate-900">
                  {t('packageTitle')}
                </h3>
                <p className="mt-1 text-xs leading-6 text-slate-500">
                  {t('packageHint')}
                </p>
              </div>

              <Input
                packageId={FIELD.flightType}
                label={t('flightType')}
                value={form.flightType}
                onChange={(event) => set({ flightType: event.target.value })}
                placeholder={t('flightTypePlaceholder')}
              />

              <AccommodationPicker
                value={accommodation}
                onChange={chooseAccommodation}
              />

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

              {hasPrice && (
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
              )}

              {priceIsDerived && derivedPrice && (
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
              <div>
                <h3 className="font-semibold text-slate-900">
                  {t('reviewTitle')}
                </h3>
                <p className="mt-1 text-xs leading-6 text-slate-500">
                  {template ? t('duplicatePhotoNote') : t('reviewHint')}
                </p>
              </div>

              <TourImageManager
                images={images}
                pending={pending}
                isBusy={isUploading}
                onPick={pickImages}
                onRemoveImage={removeImage}
                onRemovePending={removePending}
              />

              <div className="grid gap-2 rounded-2xl border border-slate-100 p-4 text-sm sm:grid-cols-2">
                <ReviewFact label={t('review.destination')}>
                  {city
                    ? locationDisplayName(city, locale)
                    : sourceTour?.destination || t('review.notStated')}
                </ReviewFact>
                <ReviewFact label={t('review.departure')}>
                  {form.departureDate
                    ? format.dateTime(form.departureDate, 'full')
                    : t('review.notStated')}
                </ReviewFact>
                <ReviewFact label={t('review.accommodation')}>
                  {accommodation === 'none'
                    ? t('accommodation.none')
                    : t('review.hotelCount', {
                        count: visibleVariants.filter(isRealVariant).length,
                      })}
                </ReviewFact>
                <ReviewFact label={t('review.price')}>
                  {derivedPrice ??
                    (form.priceAmount != null
                      ? fmt.amount(form.priceAmount, form.priceCurrency) +
                        addOnSuffix
                      : t('review.notStated'))}
                </ReviewFact>
              </div>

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
            className="flex items-start gap-2 border-t border-rose-100 bg-rose-50 px-5 py-3 text-sm text-rose-700"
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
                className="border-slate-200 text-slate-600 hover:bg-white"
              >
                {t('discard.cancel')}
              </Button>
              <Button onClick={close}>{t('discard.confirm')}</Button>
            </div>
          </footer>
        ) : (
          <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-5 py-4">
            <Button
              variant="outline"
              onClick={requestClose}
              className="border-slate-200 text-slate-600 hover:bg-slate-50"
            >
              {t('cancel')}
            </Button>
            <div className="flex gap-2">
              {step > 0 && (
                <Button
                  variant="outline"
                  onClick={() => setStep((current) => current - 1)}
                  className="gap-1.5 border-slate-200 text-slate-600 hover:bg-slate-50"
                >
                  <IconChevronLeft className="size-4 rtl:rotate-180" />
                  {t('back')}
                </Button>
              )}
              {step < 2 ? (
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
      <p className="mt-0.5 truncate font-medium text-slate-700">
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
              'rounded-xl border px-3 py-3 text-start text-sm font-medium transition-colors',
              value === mode
                ? 'border-slate-800 bg-slate-800 text-white'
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

/**
 * A trip date, drawn in the agency's own calendar.
 *
 * Deliberately not `<input type="date">`: that control speaks Gregorian
 * `mm/dd/yyyy` whatever the page locale is, so an agency that thinks in
 * «۲۴ مرداد» had to convert every date by hand — and a slip there publishes the
 * wrong departure and then quietly hides the tour as "departed". `Calendar`
 * already draws a Jalali month under `fa` and a Gregorian one under `en`.
 *
 * It expands in place rather than floating: the form is a scrolling sheet on a
 * phone, and a popover inside one is a clipping problem waiting to happen.
 */
function DateField({
  id,
  label,
  value,
  minDate,
  error,
  onChange,
}: {
  id: string;
  label: string;
  value?: Date;
  /** Anything earlier is unreachable; `Calendar` defaults this to today. */
  minDate?: Date;
  error?: string;
  onChange: (date?: Date) => void;
}) {
  const t = useTranslations('dashboard.myTours.form');
  const format = useFormatter();
  const [isOpen, setOpen] = useState(false);

  return (
    <div>
      <label htmlFor={id} className="mb-2 block font-medium text-slate-700">
        {label}
      </label>

      <div className="flex items-center gap-1.5">
        <button
          id={id}
          type="button"
          onClick={() => setOpen((open) => !open)}
          aria-expanded={isOpen}
          className={cn(
            'flex grow items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-start text-sm focus:outline-none focus:ring-1',
            error
              ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500'
              : 'border-slate-200 focus:border-slate-500 focus:ring-slate-500',
            value ? 'text-slate-700' : 'text-slate-400',
          )}
        >
          {value ? format.dateTime(value, 'full') : t('datePlaceholder')}
          <IconCalendarEvent className="size-4 shrink-0 text-slate-400" />
        </button>

        {value && (
          <button
            type="button"
            aria-label={t('dateClear')}
            onClick={() => {
              onChange(undefined);
              setOpen(false);
            }}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-50 hover:text-slate-600"
          >
            <IconX className="size-4" />
          </button>
        )}
      </div>

      {isOpen && (
        <div className="mt-2 rounded-2xl border border-slate-100 p-3">
          <Calendar
            selectedDates={value ? [value] : []}
            minSelectableDate={minDate}
            onSelectDates={(dates) => {
              // `Calendar` toggles, so tapping the chosen day clears it.
              onChange(dates[dates.length - 1]);
              if (dates.length) setOpen(false);
            }}
          />
        </div>
      )}

      {error && (
        <p role="alert" className="mt-1 text-sm text-rose-600">
          {error}
        </p>
      )}
    </div>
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
 * Optional and usually empty: most agencies sell one tour at one price, and a
 * table they had to empty first would make the common case the awkward one.
 * Once a row carries a price, the tour's price becomes the range over these —
 * the same rule the crawl applies, so a hand-entered multi-hotel tour and a
 * crawled one read identically in the listing.
 *
 * Capacity is deliberately absent here: each option's «پر شد» lives on the tour
 * card, so correcting a price can never overwrite a confirmation.
 */
function VariantEditor({
  rows,
  destinationCityId,
  destinationCity,
  allowMultiple,
  onAdd,
  onChange,
  onRemove,
}: {
  rows: VariantRow[];
  destinationCityId?: number;
  destinationCity: LocationCity | null;
  allowMultiple: boolean;
  onAdd: () => void;
  onChange: (key: number, patch: Partial<VariantRow>) => void;
  onRemove: (key: number) => void;
}) {
  const t = useTranslations('dashboard.myTours.form.variants');

  return (
    <div className="rounded-2xl border border-slate-100 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-medium text-slate-700">{t('title')}</p>
          <p className="mt-0.5 text-xs leading-6 text-slate-500">{t('hint')}</p>
        </div>
        {allowMultiple && (
          <Button
            size="sm"
            variant="outline"
            onClick={onAdd}
            className="shrink-0 gap-1.5 border-slate-200 text-slate-600 hover:bg-slate-50"
          >
            <IconPlus className="size-4" />
            {t('add')}
          </Button>
        )}
      </div>

      {rows.length > 0 && (
        <div className="mt-3 space-y-3">
          {rows.map((row, index) => (
            <div
              key={row.key}
              className="border-t border-slate-100 pt-3 first:border-t-0"
            >
              <div className="mb-2 flex items-center justify-between">
                <p className="text-xs font-medium text-slate-500">
                  {t('rowTitle', { index: index + 1 })}
                </p>
                {allowMultiple && rows.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onRemove(row.key)}
                    aria-label={t('remove')}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-500"
                  >
                    <IconTrash className="size-4" />
                  </button>
                )}
              </div>

              <HotelPicker
                scope={{ kind: 'agency' }}
                inputId={`variant-${row.key}-hotel`}
                label={t('hotelName')}
                hotel={row.hotel}
                savedName={row.hotelName}
                destinationCityId={destinationCityId}
                destinationCity={destinationCity}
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
              <div className="mt-2 grid grid-cols-2 items-end gap-2 sm:grid-cols-3">
                <Input
                  packageId={`variant-${row.key}-stars`}
                  label={t('stars')}
                  type="number"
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
