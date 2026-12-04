'use client';

import { CitySelect } from '@/components/locations/locations.component.city-select';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { ApiError } from '@/libs/api/api.types.error';
import { useCountries, useProvinces } from '@/libs/locations/locations.api';
import { LocationCity } from '@/libs/locations/locations.types';
import { locationDisplayName } from '@/libs/locations/locations.util';
import { Button, Input } from '@/ui/atoms';
import { Modal } from '@/ui/atoms/ui.modal';
import { DataView } from '@/ui/molecules';
import { IconAlertTriangle, IconPlus, IconX } from '@tabler/icons-react';
import { useLocale, useTranslations } from 'next-intl';
import { FormEvent, useState } from 'react';
import { toast } from 'react-toastify';
import {
  fetchHotelDuplicates,
  useAdminHotel,
  useCreateHotel,
  useUpdateHotel,
} from './hotels.api';
import { HotelPlace, hotelOtherNames } from './hotels.component.list';
import { NamadEvidence, PinEvidence } from './hotels.component.namad-evidence';
import { HotelReview } from './hotels.component.review';
import {
  AdminHotel,
  AdminHotelDetail,
  HOTEL_STARS,
  HotelAlias,
  SaveHotelDto,
} from './hotels.types';

const FIELD =
  'w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-primary focus:ring-1 focus:ring-primary disabled:cursor-not-allowed disabled:opacity-50';

/** Digits as people type them in either language; undefined when not a number. */
export function parseNumber(text: string): number | undefined {
  const latin = text
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/٫/g, '.')
    .replace(/[٬,\s]/g, '');
  const value = Number(latin);
  return latin && Number.isFinite(value) ? value : undefined;
}

/** A website as typed, with `https://` added when no scheme was given. */
function parseWebsite(text: string): string | null | undefined {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const url = /^[a-z][a-z\d+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(url);
    return ['http:', 'https:'].includes(parsed.protocol) && parsed.hostname.includes('.')
      ? url
      : undefined;
  } catch {
    return undefined;
  }
}

/** `hotelId` edits that hotel; `'new'` adds one; undefined keeps the modal shut. */
export function HotelFormModal({
  hotelId,
  onClose,
  onSaved,
}: {
  hotelId?: number | 'new';
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations('dashboard.hotels.form');
  const namad = useTranslations('dashboard.hotels.namad');
  const editing = typeof hotelId === 'number' ? hotelId : undefined;
  const { data, error, isLoading, refresh, reset } = useAdminHotel(editing);

  const close = () => {
    // The next open must read the hotel again, not the copy this form edited.
    void reset();
    onClose();
  };

  return (
    <Modal
      isOpen={hotelId !== undefined}
      onClose={close}
      className={data?.namadOfficial
        ? '!overflow-y-auto bg-white lg:min-w-[900px]'
        : '!overflow-y-auto bg-white lg:min-w-[640px]'}
    >
      <div className="flex flex-col gap-4 p-6">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-lg font-bold text-slate-700 lg:text-xl">
            {t(editing ? 'editTitle' : 'createTitle')}
          </h2>
          <Button variant="outline" className="!px-2" onClick={close} aria-label={t('close')}>
            <IconX className="size-5" />
          </Button>
        </div>

        {editing ? (
          <DataView
            data={data}
            error={error}
            isLoading={isLoading}
            onRetry={refresh}
            errorTitle={t('loadError.title')}
            errorMessage={t('loadError.message')}
            retryText={t('loadError.retry')}
          >
            {data && (
              <div className="space-y-4">
                <HotelReview
                  hotel={data}
                  onDecided={() => {
                    onSaved();
                    close();
                  }}
                />
                <div className={data.namadOfficial ? 'grid items-start gap-4 lg:grid-cols-[1fr_2fr]' : undefined}>
                  {data.namadOfficial && (
                    <section className="min-w-0 space-y-3 rounded-xl border border-line p-3">
                      <h3 className="font-semibold">{namad('official')}</h3>
                      <NamadEvidence official={data.namadOfficial} />
                      {data.pinEvidence && <PinEvidence evidence={data.pinEvidence} />}
                    </section>
                  )}
                  <HotelForm key={data.id} hotel={data} onClose={close} onSaved={onSaved} />
                </div>
              </div>
            )}
          </DataView>
        ) : (
          <HotelForm onClose={close} onSaved={onSaved} />
        )}
      </div>
    </Modal>
  );
}

type FormErrors = Partial<
  Record<'name' | 'city' | 'website' | 'latitude' | 'longitude' | 'form', string>
>;

function HotelForm({
  hotel,
  onClose,
  onSaved,
}: {
  hotel?: AdminHotelDetail;
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations('dashboard.hotels.form');
  const locale = useLocale();
  const errorMessage = useApiErrorMessage();

  const [initial] = useState(() => ({
    name: hotel?.name ?? '',
    nameFa: hotel?.nameFa ?? '',
    nameEn: hotel?.nameEn ?? '',
    address: hotel?.address ?? '',
    website: hotel?.website ?? '',
    stars: hotel?.stars ? String(hotel.stars) : '',
    latitude: hotel?.latitude != null ? String(hotel.latitude) : '',
    longitude: hotel?.longitude != null ? String(hotel.longitude) : '',
  }));
  const [values, setValues] = useState(initial);
  const [aliases, setAliases] = useState<HotelAlias[]>(hotel?.aliases ?? []);
  const [city, setCity] = useState<LocationCity | null>(hotel?.city ?? null);
  // Narrow the city picker; neither is saved on the hotel.
  const [countryId, setCountryId] = useState(hotel ? String(hotel.city.countryId) : '');
  const [provinceId, setProvinceId] = useState(
    hotel?.city.provinceId ? String(hotel.city.provinceId) : '',
  );
  const [errors, setErrors] = useState<FormErrors>({});
  const [duplicates, setDuplicates] = useState<AdminHotel[]>();
  const [checking, setChecking] = useState(false);

  const countries = useCountries();
  const provinces = useProvinces(Number(countryId) || undefined);
  const create = useCreateHotel();
  const update = useUpdateHotel(hotel?.id ?? 0);
  const isSaving = checking || create.isLoading || update.isLoading;

  /** Any change invalidates a duplicate warning shown for the old values. */
  const touched = (field?: keyof FormErrors) => {
    setDuplicates(undefined);
    setErrors((current) => ({ ...current, form: undefined, ...(field && { [field]: undefined }) }));
  };
  const set = (next: Partial<typeof initial>) => {
    setValues((current) => ({ ...current, ...next }));
    const field = Object.keys(next)[0] as keyof FormErrors;
    touched(field);
    // A pin-pair error can sit on either coordinate; a change to one answers it.
    if (field === 'latitude' || field === 'longitude') {
      setErrors((current) => ({ ...current, latitude: undefined, longitude: undefined }));
    }
  };
  const setAlias = (index: number, next: Partial<HotelAlias>) => {
    setAliases((current) =>
      current.map((alias, i) => (i === index ? { ...alias, ...next } : alias)),
    );
    touched();
  };
  const chooseCity = (next: LocationCity | null) => {
    setCity(next);
    if (next) {
      setCountryId(String(next.countryId));
      setProvinceId(next.provinceId ? String(next.provinceId) : '');
    }
    touched('city');
  };

  /** The changes to send, or undefined when a field is invalid. */
  const collect = (): SaveHotelDto | undefined => {
    const stars = values.stars ? Number(values.stars) : null;
    const website = parseWebsite(values.website);
    const latitude = values.latitude.trim() ? parseNumber(values.latitude) : null;
    const longitude = values.longitude.trim() ? parseNumber(values.longitude) : null;

    const found: FormErrors = {};
    if (!values.name.trim()) found.name = t('errors.name');
    if (!city) found.city = t('errors.city');
    if (website === undefined) found.website = t('errors.website');
    if (latitude === undefined || (latitude !== null && Math.abs(latitude) > 90)) {
      found.latitude = t('errors.latitude');
    }
    if (longitude === undefined || (longitude !== null && Math.abs(longitude) > 180)) {
      found.longitude = t('errors.longitude');
    }
    if (!found.latitude && !found.longitude && (latitude === null) !== (longitude === null)) {
      found[latitude === null ? 'latitude' : 'longitude'] = t('errors.pinPair');
    }
    setErrors(found);
    if (Object.keys(found).length) return undefined;

    const full: Required<Omit<SaveHotelDto, 'confirmDistinct'>> = {
      name: values.name.trim(),
      cityId: city!.id,
      nameFa: values.nameFa.trim() || null,
      nameEn: values.nameEn.trim() || null,
      address: values.address.trim() || null,
      website: website!,
      stars,
      latitude: latitude!,
      longitude: longitude!,
      aliases: aliases
        .map((alias) => ({ ...alias, name: alias.name.trim() }))
        .filter((alias) => alias.name),
    };
    if (!hotel) return full;

    // Every field sent is recorded as an admin correction, so an edit sends
    // only what changed. The pin is one value: both coordinates or neither.
    const changed: SaveHotelDto = { ...full };
    for (const key of ['name', 'nameFa', 'nameEn', 'address', 'website', 'stars'] as const) {
      if (values[key] === initial[key]) delete changed[key];
    }
    if (full.website === hotel.website) delete changed.website;
    if (full.latitude === hotel.latitude && full.longitude === hotel.longitude) {
      delete changed.latitude;
      delete changed.longitude;
    }
    if (full.cityId === hotel.city.id) delete changed.cityId;
    if (JSON.stringify(full.aliases) === JSON.stringify(hotel.aliases)) delete changed.aliases;
    return changed;
  };

  const save = async (dto: SaveHotelDto) => {
    try {
      if (!hotel) await create.submit(dto);
      else if (Object.keys(dto).some((key) => key !== 'confirmDistinct')) await update.submit(dto);
      toast.success(t(hotel ? 'saved' : 'created'));
      onSaved();
      onClose();
    } catch (error) {
      // Someone else saved the same name since the check: show who.
      if ((error as ApiError)?.code === 'hotel.possible_duplicate') {
        await checkDuplicates(dto).catch(() => undefined);
      }
      setErrors({ form: errorMessage(error, t('errors.save')) });
    }
  };

  /** True when other hotels use one of the names this save would set. */
  const checkDuplicates = async (dto: SaveHotelDto): Promise<boolean> => {
    const namesChanged =
      !hotel || ['name', 'nameFa', 'nameEn', 'aliases'].some((key) => key in dto);
    if (!namesChanged) return false;
    const names = [values.name, values.nameFa, values.nameEn, ...aliases.map((a) => a.name)]
      .map((name) => name.trim())
      .filter(Boolean);
    const found = await fetchHotelDuplicates(names, hotel?.id);
    setDuplicates(found.length ? found : undefined);
    return found.length > 0;
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const dto = collect();
    if (!dto) return;
    setChecking(true);
    try {
      if (await checkDuplicates(dto)) return;
    } catch (error) {
      setErrors({ form: errorMessage(error, t('errors.save')) });
      return;
    } finally {
      setChecking(false);
    }
    await save(dto);
  };

  const saveDistinct = async () => {
    const dto = collect();
    if (dto) await save({ ...dto, confirmDistinct: true });
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Input
            packageId="hotel-name"
            dir="auto"
            label={t('name')}
            value={values.name}
            maxLength={200}
            error={errors.name}
            aria-describedby="hotel-name-hint"
            onChange={(event) => set({ name: event.target.value })}
          />
          <p id="hotel-name-hint" className="mt-1 text-sm leading-6 text-slate-500">
            {t('nameHint')}
          </p>
        </div>
        <Input
          packageId="hotel-name-fa"
          dir="rtl"
          label={t('nameFa')}
          value={values.nameFa}
          maxLength={200}
          onChange={(event) => set({ nameFa: event.target.value })}
        />
        <Input
          packageId="hotel-name-en"
          dir="ltr"
          label={t('nameEn')}
          value={values.nameEn}
          maxLength={200}
          onChange={(event) => set({ nameEn: event.target.value })}
        />
      </div>

      <fieldset className="space-y-3 rounded-2xl border border-line p-4">
        <legend className="px-1 font-medium text-slate-700">{t('city')}</legend>
        <p className="text-sm leading-6 text-slate-600">{t('cityHint')}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <select
            aria-label={t('country')}
            className={FIELD}
            value={countryId}
            disabled={!countries.data?.length}
            onChange={(event) => {
              setCountryId(event.target.value);
              setProvinceId('');
              if (city && String(city.countryId) !== event.target.value) chooseCity(null);
            }}
          >
            <option value="">{t('anyCountry')}</option>
            {countries.data?.map((country) => (
              <option key={country.id} value={country.id}>
                {locationDisplayName(country, locale)}
              </option>
            ))}
          </select>
          <select
            aria-label={t('province')}
            className={FIELD}
            value={provinceId}
            disabled={!countryId || !provinces.data?.length}
            onChange={(event) => {
              setProvinceId(event.target.value);
              if (city && event.target.value && String(city.provinceId ?? '') !== event.target.value) {
                chooseCity(null);
              }
            }}
          >
            <option value="">{t('anyProvince')}</option>
            {provinces.data?.map((province) => (
              <option key={province.id} value={province.id}>
                {locationDisplayName(province, locale)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="hotel-city" className="sr-only">
            {t('city')}
          </label>
          <CitySelect
            inputId="hotel-city"
            value={city}
            onChange={chooseCity}
            countryId={Number(countryId) || undefined}
            provinceId={Number(provinceId) || undefined}
            placeholder={t('cityPlaceholder')}
            error={errors.city}
          />
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Input
            packageId="hotel-address"
            textarea
            rows={2}
            dir="auto"
            label={t('address')}
            value={values.address}
            maxLength={500}
            onChange={(event) => set({ address: event.target.value })}
          />
        </div>
        <Input
          packageId="hotel-website"
          dir="ltr"
          type="url"
          inputMode="url"
          label={t('website')}
          placeholder="https://"
          value={values.website}
          maxLength={300}
          error={errors.website}
          onChange={(event) => set({ website: event.target.value })}
        />
        <div>
          <label htmlFor="hotel-stars" className="mb-2 block font-medium text-slate-700">
            {t('stars')}
          </label>
          <select
            id="hotel-stars"
            className={FIELD}
            value={values.stars}
            onChange={(event) => set({ stars: event.target.value })}
          >
            <option value="">{t('starsUnknown')}</option>
            {HOTEL_STARS.map((stars) => (
              <option key={stars} value={stars}>
                {t('starsValue', { count: stars })}
              </option>
            ))}
          </select>
        </div>
      </div>

      <fieldset>
        <legend className="font-medium text-slate-700">{t('pin.title')}</legend>
        <p className="mb-2 mt-1 text-sm leading-6 text-slate-600">{t('pin.hint')}</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            packageId="hotel-latitude"
            dir="ltr"
            inputMode="decimal"
            label={t('pin.latitude')}
            placeholder="26.5326"
            value={values.latitude}
            error={errors.latitude}
            onChange={(event) => set({ latitude: event.target.value })}
          />
          <Input
            packageId="hotel-longitude"
            dir="ltr"
            inputMode="decimal"
            label={t('pin.longitude')}
            placeholder="53.9792"
            value={values.longitude}
            error={errors.longitude}
            onChange={(event) => set({ longitude: event.target.value })}
          />
        </div>
      </fieldset>

      <fieldset>
        <legend className="font-medium text-slate-700">{t('aliases.title')}</legend>
        <p className="mb-2 mt-1 text-sm leading-6 text-slate-600">{t('aliases.hint')}</p>
        <div className="space-y-2">
          {aliases.map((alias, index) => (
            <div key={index} className="flex gap-2">
              <input
                className={`${FIELD} min-w-0 flex-1`}
                dir="auto"
                maxLength={200}
                aria-label={t('aliases.name')}
                value={alias.name}
                onChange={(event) => setAlias(index, { name: event.target.value })}
              />
              <select
                className={`${FIELD} !w-auto`}
                aria-label={t('aliases.language')}
                value={alias.language}
                onChange={(event) =>
                  setAlias(index, { language: event.target.value as HotelAlias['language'] })
                }
              >
                <option value="fa">{t('aliases.fa')}</option>
                <option value="en">{t('aliases.en')}</option>
              </select>
              <Button
                type="button"
                variant="ghost"
                className="size-11 shrink-0 !p-0"
                aria-label={t('aliases.remove', { name: alias.name })}
                onClick={() => {
                  setAliases((current) => current.filter((_, i) => i !== index));
                  touched();
                }}
              >
                <IconX className="size-5" />
              </Button>
            </div>
          ))}
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-2 min-h-11 gap-1.5"
          onClick={() => setAliases((current) => [...current, { name: '', language: 'fa' }])}
        >
          <IconPlus className="size-4" />
          {t('aliases.add')}
        </Button>
      </fieldset>

      {duplicates && (
        <section
          role="alert"
          aria-labelledby="hotel-duplicates-title"
          className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50 p-4"
        >
          <h3
            id="hotel-duplicates-title"
            className="flex items-center gap-2 font-semibold text-amber-800"
          >
            <IconAlertTriangle className="size-5 shrink-0" aria-hidden="true" />
            {t('duplicates.title', { count: duplicates.length })}
          </h3>
          <p className="text-sm leading-6 text-amber-800">{t('duplicates.hint')}</p>
          <ul className="divide-y divide-amber-100 rounded-xl bg-white">
            {duplicates.map((duplicate) => (
              <li key={duplicate.id} className="px-3 py-2.5 text-sm">
                <p className="flex flex-wrap gap-x-2">
                  <span dir="auto" className="font-medium text-slate-900">
                    {duplicate.name}
                  </span>
                  {hotelOtherNames(duplicate).map((name) => (
                    <span key={name} dir="auto" className="text-slate-600">
                      {name}
                    </span>
                  ))}
                  <span className="text-slate-500">{t('duplicates.id', { id: duplicate.id })}</span>
                </p>
                <p className="mt-0.5 text-slate-600">
                  <HotelPlace hotel={duplicate} />
                </p>
                {duplicate.address && (
                  <p dir="auto" className="mt-0.5 text-slate-500">
                    {duplicate.address}
                  </p>
                )}
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              className="min-h-11"
              disabled={isSaving}
              onClick={saveDistinct}
            >
              {t('duplicates.saveDistinct')}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="min-h-11"
              onClick={() => setDuplicates(undefined)}
            >
              {t('duplicates.keepEditing')}
            </Button>
          </div>
        </section>
      )}

      {errors.form && !duplicates && (
        <p className="text-sm text-red-600" role="alert">
          {errors.form}
        </p>
      )}
      <div className="flex gap-4 pt-2">
        <Button type="submit" className="flex-1" disabled={isSaving || !!duplicates}>
          {t(isSaving ? 'saving' : 'save')}
        </Button>
        <Button type="button" variant="ghost" className="flex-1" onClick={onClose}>
          {t('cancel')}
        </Button>
      </div>
    </form>
  );
}
