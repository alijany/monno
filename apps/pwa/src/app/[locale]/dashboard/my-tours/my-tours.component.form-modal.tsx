'use client';

import { CitySelect } from '@/components/locations/locations.component.city-select';
import { LocationCity } from '@/libs/locations/locations.types';
import { locationDisplayName } from '@/libs/locations/locations.util';
import { Button, Input, Modal } from '@/ui/atoms';
import {
  IconInfoCircle,
  IconPlus,
  IconTrash,
  IconX,
} from '@tabler/icons-react';
import { useLocale } from 'next-intl';
import { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import {
  deleteTourImage,
  useCreateMyTour,
  uploadTourImage,
  useUpdateMyTour,
} from './my-tours.api';
import { PendingImage, TourImageManager } from './my-tours.component.images';
import {
  MyTour,
  MyTourPayload,
  priceBasisOptions,
  toDateInputValue,
  tourImageProblem,
  TourPriceBasis,
} from './my-tours.types';

const selectClass =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500';

interface FormState {
  title: string;
  sourceUrl: string;
  hotelName: string;
  hotelStars: string;
  nights: string;
  departureDate: string;
  returnDate: string;
  priceAmount: string;
  priceBasis: TourPriceBasis;
}

/** An option row while it is being edited; `key` only exists to render a list. */
interface VariantRow {
  key: number;
  hotelName: string;
  hotelStars: string;
  roomBasis: string;
  priceAmount: string;
}

let variantRowSeq = 0;

const emptyVariantRow = (): VariantRow => ({
  key: variantRowSeq++,
  hotelName: '',
  hotelStars: '',
  roomBasis: '',
  priceAmount: '',
});

const toVariantRows = (tour?: MyTour): VariantRow[] =>
  (tour?.variants ?? []).map((variant) => ({
    key: variantRowSeq++,
    hotelName: variant.hotelName ?? '',
    hotelStars: variant.hotelStars != null ? String(variant.hotelStars) : '',
    roomBasis: variant.roomBasis ?? '',
    priceAmount: variant.priceAmount != null ? String(variant.priceAmount) : '',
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
  departureDate: '',
  returnDate: '',
  priceAmount: '',
  priceBasis: 'per_person',
};

const fromTour = (tour: MyTour): FormState => ({
  title: tour.title ?? '',
  sourceUrl: tour.sourceUrl ?? '',
  hotelName: tour.hotelName ?? '',
  hotelStars: tour.hotelStars != null ? String(tour.hotelStars) : '',
  nights: tour.nights != null ? String(tour.nights) : '',
  departureDate: toDateInputValue(tour.departureDate),
  returnDate: toDateInputValue(tour.returnDate),
  priceAmount: tour.priceAmount != null ? String(tour.priceAmount) : '',
  priceBasis: tour.priceBasis,
});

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
  const locale = useLocale();
  const [form, setForm] = useState<FormState>(emptyForm);
  const [city, setCity] = useState<LocationCity | null>(null);
  const [error, setError] = useState<string>();
  /** Stored photos. Local, so an upload shows immediately without a list refetch. */
  const [images, setImages] = useState<string[]>([]);
  /** Picked before the tour exists — uploaded right after it is created. */
  const [pending, setPending] = useState<PendingImage[]>([]);
  const [isUploading, setUploading] = useState(false);
  const [variants, setVariants] = useState<VariantRow[]>([]);

  /**
   * Once an option carries a price the tour's own price is no longer a field —
   * it is the min→max range over the options, derived server-side by the same
   * rule the crawl uses. The inputs it replaces are disabled rather than hidden,
   * so the agency can see *why* they stopped being editable.
   */
  const pricedVariants = variants.filter(
    (row) => isRealVariant(row) && !!row.priceAmount,
  );
  const priceIsDerived = pricedVariants.length > 0;

  const create = useCreateMyTour();
  const update = useUpdateMyTour(tour?.id ?? 0);
  const isSaving = create.isLoading || update.isLoading;

  // Reset on open, and key the effect on the tour so switching rows in the list
  // can never leave the previous tour's half-typed values behind.
  useEffect(() => {
    if (!isOpen) return;
    setForm(tour ? fromTour(tour) : emptyForm);
    setCity(null);
    setError(undefined);
    setImages(tour?.images ?? []);
    setPending([]);
    setVariants(toVariantRows(tour));
  }, [isOpen, tour]);

  /**
   * A preview's blob URL is released at each of the three points it stops being
   * shown — dropped, uploaded, or the modal closed. Doing it here rather than in
   * an effect keeps it out of a state updater, where React may run it twice.
   */
  const handleClose = () => {
    pending.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    setPending([]);
    onClose();
  };

  const set = (patch: Partial<FormState>) =>
    setForm((current) => ({ ...current, ...patch }));

  const setVariant = (key: number, patch: Partial<VariantRow>) =>
    setVariants((current) =>
      current.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    );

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
      const problem = tourImageProblem(file, already);
      if (problem) {
        toast.error(problem);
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
          (caught as { message?: string })?.message ??
            'بارگذاری تصویر انجام نشد',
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
        (caught as { message?: string })?.message ?? 'حذف تصویر انجام نشد',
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
          `تصویر «${item.file.name}» ثبت نشد: ${
            (caught as { message?: string })?.message ?? 'خطای نامشخص'
          }`,
        );
      }
      URL.revokeObjectURL(item.previewUrl);
    }
  };

  const submit = async () => {
    // A tour with neither a destination nor a name is a row nobody can find
    // again — the one thing worth blocking. Everything else may stay unknown.
    if (!city && !tour?.destination && !form.title.trim()) {
      setError('دست‌کم مقصد یا عنوان تور را وارد کنید.');
      return;
    }
    if (
      form.departureDate &&
      form.returnDate &&
      form.returnDate < form.departureDate
    ) {
      setError('تاریخ برگشت نمی‌تواند پیش از تاریخ رفت باشد.');
      return;
    }

    const sourceUrl = normalizeTourUrl(form.sourceUrl);
    if (form.sourceUrl.trim() && !sourceUrl) {
      setError('آدرس صفحهٔ تور باید یک لینک معتبر باشد.');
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
        ? new Date(form.departureDate).toISOString()
        : undefined,
      returnDate: form.returnDate
        ? new Date(form.returnDate).toISOString()
        : undefined,
      // A price the options already decide must not also be sent as a field:
      // the server would derive it back over the top, and a stale number in the
      // request is a number someone will later swear they saw saved.
      priceAmount:
        !priceIsDerived && form.priceAmount
          ? Number(form.priceAmount)
          : undefined,
      priceBasis: form.priceAmount ? form.priceBasis : undefined,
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
        priceAmount: row.priceAmount ? Number(row.priceAmount) : undefined,
      })),
    };

    try {
      if (tour) {
        await update.submit(payload);
        toast.success('تور به‌روزرسانی شد');
      } else {
        const created = await create.submit(payload);
        toast.success('تور ثبت شد');
        if (created?.tour && pending.length) {
          await uploadPending(created.tour.id);
        }
      }
      onSaved();
      handleClose();
    } catch (caught) {
      setError(
        (caught as { message?: string })?.message ?? 'ثبت تور انجام نشد.',
      );
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      className="bg-white lg:min-w-[560px]"
    >
      <div className="flex max-h-[85vh] flex-col">
        <header className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2 className="font-bold text-slate-900">
            {tour ? 'ویرایش تور' : 'ثبت تور جدید'}
          </h2>
          <button
            type="button"
            onClick={handleClose}
            aria-label="بستن"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-50 hover:text-slate-600"
          >
            <IconX className="size-5" />
          </button>
        </header>

        <div className="grow space-y-4 overflow-auto px-5 py-4">
          <div>
            <label className="mb-2 block font-medium text-slate-700">
              مقصد
            </label>
            <CitySelect
              value={city}
              onChange={setCity}
              placeholder="جستجوی شهر — مثلاً کیش"
            />
            {tour?.destination && (
              <p className="mt-1.5 text-xs text-slate-500">
                مقصد فعلی: {tour.destination} — برای تغییر، شهر تازه را انتخاب
                کنید.
              </p>
            )}
          </div>

          <Input
            label="عنوان تور"
            value={form.title}
            onChange={(event) => set({ title: event.target.value })}
            placeholder="تور کیش ۳ شب و ۴ روز"
          />

          <Input
            label="لینک این تور در وب‌سایت آژانس (اختیاری)"
            type="url"
            dir="ltr"
            value={form.sourceUrl}
            onChange={(event) => set({ sourceUrl: event.target.value })}
            placeholder="https://example.com/tours/kish"
          />

          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="تاریخ رفت"
              type="date"
              dir="ltr"
              value={form.departureDate}
              onChange={(event) => set({ departureDate: event.target.value })}
            />
            <Input
              label="تاریخ برگشت"
              type="date"
              dir="ltr"
              value={form.returnDate}
              onChange={(event) => set({ returnDate: event.target.value })}
            />
            <Input
              label={priceIsDerived ? 'هتل (از گزینه‌ها خوانده می‌شود)' : 'هتل'}
              value={priceIsDerived ? '' : form.hotelName}
              disabled={priceIsDerived}
              onChange={(event) => set({ hotelName: event.target.value })}
            />
            <Input
              label="ستارهٔ هتل"
              type="number"
              min={1}
              max={5}
              dir="ltr"
              value={priceIsDerived ? '' : form.hotelStars}
              disabled={priceIsDerived}
              onChange={(event) => set({ hotelStars: event.target.value })}
            />
            <Input
              label="تعداد شب"
              type="number"
              min={0}
              dir="ltr"
              value={form.nights}
              onChange={(event) => set({ nights: event.target.value })}
            />
            <Input
              label={
                priceIsDerived
                  ? 'قیمت (از گزینه‌ها محاسبه می‌شود)'
                  : 'قیمت (تومان)'
              }
              type="number"
              min={0}
              dir="ltr"
              value={priceIsDerived ? '' : form.priceAmount}
              disabled={priceIsDerived}
              onChange={(event) => set({ priceAmount: event.target.value })}
            />
          </div>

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

          {/* Only meaningful once there is a price — a basis without an amount
              describes nothing. */}
          {form.priceAmount && !priceIsDerived && (
            <div>
              <label className="mb-2 block font-medium text-slate-700">
                این قیمت برای چیست؟
              </label>
              <select
                className={selectClass}
                value={form.priceBasis}
                onChange={(event) =>
                  set({ priceBasis: event.target.value as TourPriceBasis })
                }
              >
                {priceBasisOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          )}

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
            هر فیلدی را که مطمئن نیستید خالی بگذارید — «نامشخص» نمایش داده
            می‌شود و هیچ عددی حدس زده نمی‌شود. تورهای ثبت‌شده پس از فعال‌شدن
            آژانس، در فهرست عمومی وروی به مسافران نشان داده می‌شوند.
          </p>

          {error && <p className="text-sm text-rose-600">{error}</p>}
        </div>

        <footer className="flex justify-end gap-2 border-t border-slate-100 px-5 py-4">
          <Button
            variant="outline"
            onClick={handleClose}
            className="border-slate-200 text-slate-600 hover:bg-slate-50"
          >
            انصراف
          </Button>
          <Button onClick={submit} disabled={isSaving}>
            {isSaving ? 'در حال ثبت…' : tour ? 'ذخیرهٔ تغییرات' : 'ثبت تور'}
          </Button>
        </footer>
      </div>
    </Modal>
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
  return (
    <div className="rounded-2xl border border-slate-100 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-medium text-slate-700">گزینه‌های هتل (اختیاری)</p>
          <p className="mt-0.5 text-xs leading-6 text-slate-500">
            اگر این تور چند هتل دارد، هرکدام را جدا وارد کنید — قیمت تور به‌صورت
            «از … تا …» از روی همین‌ها ساخته می‌شود.
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={onAdd}
          className="shrink-0 gap-1.5 border-slate-200 text-slate-600 hover:bg-slate-50"
        >
          <IconPlus className="size-4" />
          افزودن هتل
        </Button>
      </div>

      {rows.length > 0 && (
        <div className="mt-3 space-y-3">
          {rows.map((row) => (
            <div
              key={row.key}
              className="grid grid-cols-2 items-end gap-2 border-t border-slate-100 pt-3 sm:grid-cols-[2fr_1fr_1fr_1fr_auto]"
            >
              <Input
                label="نام هتل"
                value={row.hotelName}
                onChange={(event) =>
                  onChange(row.key, { hotelName: event.target.value })
                }
              />
              <Input
                label="ستاره"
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
                label="نوع اتاق"
                placeholder="دو تخته"
                value={row.roomBasis}
                onChange={(event) =>
                  onChange(row.key, { roomBasis: event.target.value })
                }
              />
              <Input
                label="قیمت (تومان)"
                type="number"
                min={0}
                dir="ltr"
                value={row.priceAmount}
                onChange={(event) =>
                  onChange(row.key, { priceAmount: event.target.value })
                }
              />
              <button
                type="button"
                onClick={() => onRemove(row.key)}
                aria-label="حذف این گزینه"
                className="mb-1 rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-500"
              >
                <IconTrash className="size-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
