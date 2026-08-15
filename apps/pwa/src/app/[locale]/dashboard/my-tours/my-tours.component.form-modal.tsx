'use client';

import { CitySelect } from '@/components/locations/locations.component.city-select';
import { BUSINESS_TIME_ZONE } from '@/i18n/i18n.config';
import { LocationCity } from '@/libs/locations/locations.types';
import { locationDisplayName } from '@/libs/locations/locations.util';
import { cn } from '@/libs/style/style.util.helpers';
import { Button, CurrencyInput, Input, Modal } from '@/ui/atoms';
import { Calendar } from '@/ui/molecules';
import { TZDate } from '@date-fns/tz';
import {
  IconAlertTriangle,
  IconCalendarEvent,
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
  MyTour,
  MyTourPayload,
  priceBasisValues,
  TOUR_IMAGE_MAX_BYTES,
  TOUR_IMAGE_MAX_COUNT,
  tourImageProblem,
  TourPriceBasis,
} from './my-tours.types';

const selectClass =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500';

/** Stable ids, so every label points at its own field (see `VariantEditor`). */
const FIELD = {
  destination: 'tour-destination',
  title: 'tour-title',
  sourceUrl: 'tour-source-url',
  departureDate: 'tour-departure-date',
  returnDate: 'tour-return-date',
  hotel: 'tour-hotel',
  hotelStars: 'tour-hotel-stars',
  nights: 'tour-nights',
  price: 'tour-price',
} as const;

interface FormState {
  title: string;
  sourceUrl: string;
  hotelName: string;
  hotelStars: string;
  nights: string;
  departureDate?: Date;
  returnDate?: Date;
  priceAmount: number | null;
  priceBasis: TourPriceBasis;
}

/** An option row while it is being edited; `key` only exists to render a list. */
interface VariantRow {
  key: number;
  hotelName: string;
  hotelStars: string;
  roomBasis: string;
  priceAmount: number | null;
}

/** What went wrong, and which field the agency has to go back to. */
interface Problem {
  message: string;
  fieldId?: string;
}

let variantRowSeq = 0;

const emptyVariantRow = (): VariantRow => ({
  key: variantRowSeq++,
  hotelName: '',
  hotelStars: '',
  roomBasis: '',
  priceAmount: null,
});

const toVariantRows = (tour?: MyTour): VariantRow[] =>
  (tour?.variants ?? []).map((variant) => ({
    key: variantRowSeq++,
    hotelName: variant.hotelName ?? '',
    hotelStars: variant.hotelStars != null ? String(variant.hotelStars) : '',
    roomBasis: variant.roomBasis ?? '',
    priceAmount: variant.priceAmount ?? null,
  }));

/** A row is a real option only once it names a hotel or a room type. */
const isRealVariant = (row: VariantRow) =>
  !!row.hotelName.trim() || !!row.roomBasis.trim();

const emptyForm: FormState = {
  title: '',
  sourceUrl: '',
  hotelName: '',
  hotelStars: '',
  nights: '',
  departureDate: undefined,
  returnDate: undefined,
  priceAmount: null,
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
  hotelName: tour.hotelName ?? '',
  hotelStars: tour.hotelStars != null ? String(tour.hotelStars) : '',
  nights: tour.nights != null ? String(tour.nights) : '',
  departureDate: toDate(tour.departureDate),
  returnDate: toDate(tour.returnDate),
  priceAmount: tour.priceAmount ?? null,
  priceBasis: tour.priceBasis,
});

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
    variants.map((row) => [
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
  onClose,
  onSaved,
}: {
  isOpen: boolean;
  /** Present when editing; absent when adding. */
  tour?: MyTour;
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations('dashboard.myTours.form');
  const tBasis = useTranslations('dashboard.myTours.priceBasis');
  const locale = useLocale();
  const fmt = useMyTourFormat();
  const [form, setForm] = useState<FormState>(emptyForm);
  const [city, setCity] = useState<LocationCity | null>(null);
  const [problem, setProblem] = useState<Problem>();
  /** Stored photos. Local, so an upload shows immediately without a list refetch. */
  const [images, setImages] = useState<string[]>([]);
  /** Picked before the tour exists — uploaded right after it is created. */
  const [pending, setPending] = useState<PendingImage[]>([]);
  const [isUploading, setUploading] = useState(false);
  const [variants, setVariants] = useState<VariantRow[]>([]);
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
    (row) => isRealVariant(row) && row.priceAmount != null,
  );
  const priceIsDerived = pricedVariants.length > 0;
  const derivedPrice = priceIsDerived
    ? fmt.range(
        Math.min(...pricedVariants.map((row) => row.priceAmount!)),
        Math.max(...pricedVariants.map((row) => row.priceAmount!)),
      )
    : undefined;

  const create = useCreateMyTour();
  const update = useUpdateMyTour(tour?.id ?? 0);
  const isSaving = create.isLoading || update.isLoading;

  const isDirty =
    snapshot(form, city?.id ?? null, variants, pending.length) !== openedWith;

  // Reset on open, and key the effect on the tour so switching rows in the list
  // can never leave the previous tour's half-typed values behind.
  useEffect(() => {
    if (!isOpen) return;
    const next = tour ? fromTour(tour) : emptyForm;
    setForm(next);
    setCity(null);
    setProblem(undefined);
    setImages(tour?.images ?? []);
    setPending([]);
    const rows = toVariantRows(tour);
    setVariants(rows);
    setConfirmingDiscard(false);
    setOpenedWith(snapshot(next, null, rows, 0));
  }, [isOpen, tour]);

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
        toast.error(
          (caught as { message?: string })?.message ?? t('images.uploadFailed'),
        );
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
      toast.error(
        (caught as { message?: string })?.message ?? t('images.deleteFailed'),
      );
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
              (caught as { message?: string })?.message ?? t('errors.unknown'),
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
    if (!city && !tour?.destination && !form.title.trim()) {
      fail(t('errors.needDestinationOrTitle'), FIELD.destination);
      return;
    }

    const departure = dayValue(form.departureDate);
    const returning = dayValue(form.returnDate);
    if (departure && returning && returning < departure) {
      fail(t('errors.returnBeforeDeparture'), FIELD.returnDate);
      return;
    }

    const sourceUrl = normalizeTourUrl(form.sourceUrl);
    if (form.sourceUrl.trim() && !sourceUrl) {
      fail(t('errors.invalidUrl'), FIELD.sourceUrl);
      return;
    }

    const payload: MyTourPayload = {
      // Null is deliberate on edit: clearing the input removes an earlier URL.
      sourceUrl,
      title: form.title.trim() || undefined,
      // Send the picked city's id *and* its name: the id is the structured
      // fact, the name keeps the tour readable wherever the raw text is shown.
      destinationCityId: city?.id,
      destination: city ? locationDisplayName(city, locale) : undefined,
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
        !priceIsDerived && form.priceAmount != null
          ? form.priceAmount
          : undefined,
      priceBasis:
        !priceIsDerived && form.priceAmount != null
          ? form.priceBasis
          : undefined,
      hotelName: priceIsDerived
        ? undefined
        : form.hotelName.trim() || undefined,
      hotelStars:
        !priceIsDerived && form.hotelStars
          ? Number(form.hotelStars)
          : undefined,
      // A tour the agency just described is a tour they are confirming.
      capacityStatus: tour ? undefined : 'available',
      // Sent as a complete set — including `[]`, which is how the agency
      // removes the last option and goes back to a single-price tour.
      variants: variants.filter(isRealVariant).map((row) => ({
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
      fail((caught as { message?: string })?.message ?? t('errors.saveFailed'));
    }
  };

  const fieldError = (id: string) =>
    problem?.fieldId === id ? problem.message : undefined;

  return (
    <Modal
      isOpen={isOpen}
      onClose={requestClose}
      className="bg-white lg:min-w-[560px]"
    >
      <div className="flex max-h-[85vh] flex-col">
        <header className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2 className="font-bold text-slate-900">
            {tour ? t('editTitle') : t('createTitle')}
          </h2>
          <button
            type="button"
            onClick={requestClose}
            aria-label={t('close')}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-50 hover:text-slate-600"
          >
            <IconX className="size-5" />
          </button>
        </header>

        <div className="grow space-y-4 overflow-auto px-5 py-4">
          {/* Said before the first keystroke, not after a failed save. */}
          <p className="text-xs leading-6 text-slate-500">{t('requiredHint')}</p>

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
            {tour?.destination && (
              <p className="mt-1.5 text-xs text-slate-500">
                {t('currentDestination', { name: tour.destination })}
              </p>
            )}
          </div>

          <Input
            packageId={FIELD.title}
            label={t('titleLabel')}
            value={form.title}
            onChange={(event) => set({ title: event.target.value })}
            placeholder={t('titlePlaceholder')}
          />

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

          <div className="grid gap-3 sm:grid-cols-2">
            <DateField
              id={FIELD.departureDate}
              label={t('departureDate')}
              value={form.departureDate}
              // Never floor an existing value out of reach: a tour being
              // corrected may well have left already.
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

          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              packageId={FIELD.nights}
              label={t('nights')}
              type="number"
              min={0}
              dir="ltr"
              value={form.nights}
              onChange={(event) => set({ nights: event.target.value })}
            />

            {!priceIsDerived && (
              <>
                <Input
                  packageId={FIELD.hotel}
                  label={t('hotel')}
                  value={form.hotelName}
                  onChange={(event) => set({ hotelName: event.target.value })}
                />
                <Input
                  packageId={FIELD.hotelStars}
                  label={t('hotelStars')}
                  type="number"
                  min={1}
                  max={5}
                  dir="ltr"
                  value={form.hotelStars}
                  onChange={(event) => set({ hotelStars: event.target.value })}
                />
                <CurrencyInput
                  packageId={FIELD.price}
                  label={t('price')}
                  value={form.priceAmount}
                  onValueChange={(priceAmount) => set({ priceAmount })}
                />
              </>
            )}
          </div>

          {/* Only meaningful once there is a price — a basis without an amount
              describes nothing — and kept next to the amount it describes. */}
          {form.priceAmount != null && !priceIsDerived && (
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

          <VariantEditor
            rows={variants}
            onAdd={() =>
              setVariants((current) => [...current, emptyVariantRow()])
            }
            onChange={setVariant}
            onRemove={(key) =>
              setVariants((current) => current.filter((row) => row.key !== key))
            }
          />

          <TourImageManager
            images={images}
            pending={pending}
            isBusy={isUploading}
            onPick={pickImages}
            onRemoveImage={removeImage}
            onRemovePending={removePending}
          />

          {/* Stated in the form, not discovered later: this is publishing. */}
          <p className="flex items-start gap-2 rounded-2xl bg-slate-50 px-4 py-3 text-xs leading-6 text-slate-500">
            <IconInfoCircle className="mt-0.5 size-4 shrink-0 text-slate-400" />
            {t('publishNote')}
          </p>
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
          <footer className="flex justify-end gap-2 border-t border-slate-100 px-5 py-4">
            <Button
              variant="outline"
              onClick={requestClose}
              className="border-slate-200 text-slate-600 hover:bg-slate-50"
            >
              {t('cancel')}
            </Button>
            <Button onClick={submit} disabled={isSaving}>
              {isSaving ? t('saving') : tour ? t('save') : t('create')}
            </Button>
          </footer>
        )}
      </div>
    </Modal>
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
  onAdd,
  onChange,
  onRemove,
}: {
  rows: VariantRow[];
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
        <Button
          size="sm"
          variant="outline"
          onClick={onAdd}
          className="shrink-0 gap-1.5 border-slate-200 text-slate-600 hover:bg-slate-50"
        >
          <IconPlus className="size-4" />
          {t('add')}
        </Button>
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
                <button
                  type="button"
                  onClick={() => onRemove(row.key)}
                  aria-label={t('remove')}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-500"
                >
                  <IconTrash className="size-4" />
                </button>
              </div>

              {/* Every field carries its own id: the `Input` atom falls back to
                  the label text, which made all four labels in every row point
                  at the first row's fields. */}
              <div className="grid grid-cols-2 items-end gap-2 sm:grid-cols-[2fr_1fr_1fr_1fr]">
                <Input
                  packageId={`variant-${row.key}-hotel`}
                  label={t('hotelName')}
                  value={row.hotelName}
                  onChange={(event) =>
                    onChange(row.key, { hotelName: event.target.value })
                  }
                />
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
