'use client';

import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { useCountries, useProvinces } from '@/libs/locations/locations.api';
import { locationDisplayName } from '@/libs/locations/locations.util';
import { Button, Input } from '@/ui/atoms';
import { Modal } from '@/ui/atoms/ui.modal';
import { DataView } from '@/ui/molecules';
import { IconPlus, IconX } from '@tabler/icons-react';
import { useLocale, useTranslations } from 'next-intl';
import { FormEvent, ReactNode, useState } from 'react';
import { toast } from 'react-toastify';
import { useAdminCity, useCreateCity, useUpdateCity } from './locations.api';
import { PrioritySelect } from './locations.component.priority';
import {
  AdminCityDetail,
  CityAlias,
  CityOverridableField,
  SaveCityDto,
  SearchPriority,
} from './locations.types';

const FIELD =
  'w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-primary focus:ring-1 focus:ring-primary disabled:cursor-not-allowed disabled:opacity-50';

/** Digits as people type them in either language; undefined when not a number. */
function parseNumber(text: string): number | undefined {
  const latin = text
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/٫/g, '.')
    .replace(/[٬,\s]/g, '');
  const value = Number(latin);
  return latin && Number.isFinite(value) ? value : undefined;
}

/** `cityId` edits that city; `'new'` adds one; undefined keeps the modal shut. */
export function CityFormModal({
  cityId,
  onClose,
  onSaved,
}: {
  cityId?: number | 'new';
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations('dashboard.locations.form');
  const editing = typeof cityId === 'number' ? cityId : undefined;
  const { data, error, isLoading, refresh, reset } = useAdminCity(editing);

  const close = () => {
    // The next open must read the city again, not the copy this form edited.
    void reset();
    onClose();
  };

  return (
    <Modal
      isOpen={cityId !== undefined}
      onClose={close}
      className="!overflow-y-auto bg-white lg:min-w-[600px]"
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
            {data && <CityForm key={data.id} city={data} onClose={close} onSaved={onSaved} />}
          </DataView>
        ) : (
          <CityForm onClose={close} onSaved={onSaved} />
        )}
      </div>
    </Modal>
  );
}

type FormErrors = Partial<
  Record<'country' | 'nameEn' | 'latitude' | 'longitude' | 'population' | 'form', string>
>;

function CityForm({
  city,
  onClose,
  onSaved,
}: {
  city?: AdminCityDetail;
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations('dashboard.locations.form');
  const tPriority = useTranslations('dashboard.locations.priority');
  const locale = useLocale();
  const errorMessage = useApiErrorMessage();

  const [initial] = useState(() => ({
    countryId: city ? String(city.country.id) : '',
    provinceId: city?.province ? String(city.province.id) : '',
    nameEn: city?.nameEn ?? '',
    nameFa: city?.nameFa ?? '',
    latitude: city ? String(city.latitude) : '',
    longitude: city ? String(city.longitude) : '',
    population: city ? String(city.population) : '',
    timezone: city?.timezone ?? '',
    searchPriority: String(city?.searchPriority ?? 0),
  }));
  const [values, setValues] = useState(initial);
  const [aliases, setAliases] = useState<CityAlias[]>(city?.aliases ?? []);
  const [errors, setErrors] = useState<FormErrors>({});
  const [timezones] = useState(() => Intl.supportedValuesOf('timeZone'));

  const countries = useCountries();
  const provinces = useProvinces(Number(values.countryId) || undefined);
  const create = useCreateCity();
  const update = useUpdateCity(city?.id ?? 0);
  const isSaving = create.isLoading || update.isLoading;

  const set = (next: Partial<typeof initial>) => {
    setValues((current) => ({ ...current, ...next }));
    setErrors((current) => {
      const rest = { ...current, form: undefined };
      for (const key of Object.keys(next)) {
        rest[(key === 'countryId' ? 'country' : key) as keyof FormErrors] = undefined;
      }
      return rest;
    });
  };
  const setAlias = (index: number, next: Partial<CityAlias>) =>
    setAliases((current) =>
      current.map((alias, i) => (i === index ? { ...alias, ...next } : alias)),
    );

  /** A label that says when imports no longer refresh this field. */
  const edited = (field: CityOverridableField): ReactNode =>
    city?.overriddenFields.includes(field) && (
      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-normal text-slate-500">
        {t('edited')}
      </span>
    );

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const latitude = parseNumber(values.latitude);
    const longitude = parseNumber(values.longitude);
    const population = values.population.trim() ? parseNumber(values.population) : null;

    const found: FormErrors = {};
    if (!values.countryId) found.country = t('errors.country');
    if (!values.nameEn.trim()) found.nameEn = t('errors.nameEn');
    if (latitude === undefined || Math.abs(latitude) > 90) found.latitude = t('errors.latitude');
    if (longitude === undefined || Math.abs(longitude) > 180) found.longitude = t('errors.longitude');
    if (population === undefined || (population !== null && (population < 0 || !Number.isInteger(population)))) {
      found.population = t('errors.population');
    }
    setErrors(found);
    if (Object.keys(found).length) return;

    const full: Required<SaveCityDto> = {
      countryId: Number(values.countryId),
      provinceId: Number(values.provinceId) || null,
      nameEn: values.nameEn.trim(),
      nameFa: values.nameFa.trim() || null,
      latitude: latitude!,
      longitude: longitude!,
      population: population!,
      timezone: values.timezone.trim() || null,
      searchPriority: Number(values.searchPriority) as SearchPriority,
      aliases: aliases.filter((alias) => alias.name.trim()),
    };
    // Every field sent for an imported city becomes an override, so an edit
    // sends only what changed.
    const changed: SaveCityDto = { ...full };
    if (city) {
      for (const key of Object.keys(initial) as (keyof typeof initial)[]) {
        if (values[key] === initial[key]) delete changed[key];
      }
      if (JSON.stringify(full.aliases) === JSON.stringify(city.aliases)) delete changed.aliases;
    }

    try {
      if (!city) await create.submit(changed);
      else if (Object.keys(changed).length) await update.submit(changed);
      toast.success(t(city ? 'saved' : 'created'));
      onSaved();
      onClose();
    } catch (error) {
      setErrors({ form: errorMessage(error, t('errors.save')) });
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {city?.source === 'geonames' && (
        <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-sm leading-6 text-slate-600">
          {t('overrideHint')}
        </p>
      )}
      {countries.data?.length === 0 && (
        <p className="rounded-xl bg-amber-50 px-3 py-2.5 text-sm leading-6 text-amber-700">
          {t('noCountries')}
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          packageId="city-name-fa"
          dir="rtl"
          label={t('nameFa')}
          labelRight={edited('nameFa')}
          value={values.nameFa}
          maxLength={200}
          onChange={(event) => set({ nameFa: event.target.value })}
        />
        <Input
          packageId="city-name-en"
          dir="ltr"
          label={t('nameEn')}
          labelRight={edited('nameEn')}
          value={values.nameEn}
          maxLength={200}
          error={errors.nameEn}
          onChange={(event) => set({ nameEn: event.target.value })}
        />

        <div>
          <label htmlFor="city-country" className="mb-2 flex items-center gap-2 font-medium text-slate-700">
            {t('country')}
            {edited('country')}
          </label>
          <select
            id="city-country"
            className={FIELD}
            value={values.countryId}
            disabled={!countries.data?.length}
            onChange={(event) => set({ countryId: event.target.value, provinceId: '' })}
          >
            <option value="">{t('chooseCountry')}</option>
            {countries.data?.map((country) => (
              <option key={country.id} value={country.id}>
                {locationDisplayName(country, locale)}
              </option>
            ))}
          </select>
          {errors.country && (
            <p className="mt-1 text-sm text-red-600" role="alert">
              {errors.country}
            </p>
          )}
        </div>
        <div>
          <label htmlFor="city-province" className="mb-2 flex items-center gap-2 font-medium text-slate-700">
            {t('province')}
            {edited('province')}
          </label>
          <select
            id="city-province"
            className={FIELD}
            value={values.provinceId}
            disabled={!values.countryId || !provinces.data}
            onChange={(event) => set({ provinceId: event.target.value })}
          >
            <option value="">{t('noProvince')}</option>
            {provinces.data?.map((province) => (
              <option key={province.id} value={province.id}>
                {locationDisplayName(province, locale)}
              </option>
            ))}
          </select>
        </div>

        <Input
          packageId="city-latitude"
          dir="ltr"
          inputMode="decimal"
          label={t('latitude')}
          labelRight={edited('latitude')}
          placeholder="35.6944"
          value={values.latitude}
          error={errors.latitude}
          onChange={(event) => set({ latitude: event.target.value })}
        />
        <Input
          packageId="city-longitude"
          dir="ltr"
          inputMode="decimal"
          label={t('longitude')}
          labelRight={edited('longitude')}
          placeholder="51.4215"
          value={values.longitude}
          error={errors.longitude}
          onChange={(event) => set({ longitude: event.target.value })}
        />
        <Input
          packageId="city-population"
          dir="ltr"
          inputMode="numeric"
          label={t('population')}
          labelRight={edited('population')}
          value={values.population}
          error={errors.population}
          onChange={(event) => set({ population: event.target.value })}
        />
        <Input
          packageId="city-timezone"
          dir="ltr"
          list="city-timezones"
          label={t('timezone')}
          labelRight={edited('timezone')}
          placeholder="Asia/Tehran"
          value={values.timezone}
          onChange={(event) => set({ timezone: event.target.value })}
        />
        <datalist id="city-timezones">
          {timezones.map((zone) => (
            <option key={zone} value={zone} />
          ))}
        </datalist>

        <div className="sm:col-span-2">
          <label htmlFor="city-priority" className="mb-2 block font-medium text-slate-700">
            {tPriority('label')}
          </label>
          <PrioritySelect
            id="city-priority"
            className={`${FIELD} sm:max-w-xs`}
            aria-describedby="city-priority-hint"
            value={Number(values.searchPriority) as SearchPriority}
            onChange={(next) => set({ searchPriority: String(next) })}
          />
          <p id="city-priority-hint" className="mt-1 text-sm leading-6 text-slate-500">
            {tPriority('hint')}
          </p>
        </div>
      </div>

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
                  setAlias(index, { language: event.target.value as CityAlias['language'] })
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
                onClick={() => setAliases((current) => current.filter((_, i) => i !== index))}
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

      {errors.form && (
        <p className="text-sm text-red-600" role="alert">
          {errors.form}
        </p>
      )}
      <div className="flex gap-4 pt-2">
        <Button type="submit" className="flex-1" disabled={isSaving}>
          {t(isSaving ? 'saving' : 'save')}
        </Button>
        <Button type="button" variant="ghost" className="flex-1" onClick={onClose}>
          {t('cancel')}
        </Button>
      </div>
    </form>
  );
}
