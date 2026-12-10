'use client';

import { CitySelect } from '@/components/locations/locations.component.city-select';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { LocationCity } from '@/libs/locations/locations.types';
import { locationDisplayName } from '@/libs/locations/locations.util';
import { Button, Input } from '@/ui/atoms';
import { Spinner } from '@/ui/atoms/ui.atoms.spinner';
import {
  Combobox,
  ComboboxButton,
  ComboboxInput,
  ComboboxOption,
  ComboboxOptions,
} from '@headlessui/react';
import { IconPlus, IconSelector, IconX } from '@tabler/icons-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { proposeHotel, useHotelSearch } from '@/libs/hotels/hotels.api';
import { CatalogHotel, HotelPickerScope } from '@/libs/hotels/hotels.types';

/** The last option of a search: add what was typed as a new hotel. */
interface ProposeChoice {
  propose: string;
}

type Choice = CatalogHotel | ProposeChoice;

const isProposal = (choice: Choice | null): choice is ProposeChoice =>
  !!choice && 'propose' in choice;

/** "Kish · Hormozgan · Iran", in the reader's language. */
function useHotelPlace() {
  const locale = useLocale();
  return (hotel: CatalogHotel) =>
    [hotel.city, hotel.city.province, hotel.city.country]
      .filter((place) => !!place)
      .map((place) => locationDisplayName(place!, locale))
      .join(' · ');
}

/**
 * One option's hotel, chosen from the shared catalog — on the agency's tour
 * form and the admin's alike.
 *
 * Search spans every city with the tour's destination listed first, because a
 * multi-stop tour can stay outside it; each result names its city, which is
 * also how two hotels of one name are told apart. On the agency form a hotel
 * the catalog lacks is proposed in place — name and city — and selected at
 * once, so the tour is saved in the same sitting. An admin adds it on the
 * Hotels page, where it is reviewed as it is created.
 */
export function HotelPicker({
  scope,
  inputId,
  label,
  hotel,
  savedName,
  destinationCityId,
  destinationCity,
  hideHint = false,
  onChange,
}: {
  scope: HotelPickerScope;
  inputId: string;
  label: string;
  hotel: CatalogHotel | null;
  /** The option's saved text: what travelers see, which may predate the link. */
  savedName: string;
  /** Ranked first in the results. */
  destinationCityId?: number;
  /** Prefills a proposal's city when the form has picked one. */
  destinationCity?: LocationCity | null;
  /** For a list of pickers whose caller states the search hint once above them. */
  hideHint?: boolean;
  onChange: (hotel: CatalogHotel | null) => void;
}) {
  const t = useTranslations('common.hotelPicker');
  const place = useHotelPlace();
  const canPropose = scope.kind === 'agency';
  const pendingLabel = canPropose ? t('pending') : t('pendingAgency');
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [proposing, setProposing] = useState<string>();

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 350);
    return () => clearTimeout(timer);
  }, [query]);

  const { data: hotels, isLoading } = useHotelSearch(
    scope,
    debounced,
    destinationCityId,
  );
  const searched = !!debounced && !isLoading;

  const choose = (choice: Choice | null) => {
    if (isProposal(choice)) {
      setProposing(choice.propose);
      return;
    }
    onChange(choice);
  };

  const textDiffers =
    !!hotel && !!savedName.trim() && savedName.trim() !== hotel.name;

  return (
    <div className="space-y-1.5">
      <label htmlFor={inputId} className="block font-medium text-slate-700">
        {label}
      </label>
      <Combobox<Choice | null>
        value={hotel}
        onChange={choose}
        by={(a, b) =>
          !isProposal(a) && !isProposal(b) && !!a && !!b && a.id === b.id
        }
        immediate
      >
        <div className="relative">
          <div className="flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 focus-within:border-slate-500 focus-within:ring-1 focus-within:ring-slate-500">
            <ComboboxInput<Choice | null>
              id={inputId}
              dir="auto"
              autoComplete="off"
              className="min-w-0 flex-1 bg-transparent py-0.5 text-sm text-slate-700 outline-none"
              displayValue={(choice) =>
                choice && !isProposal(choice) ? choice.name : ''
              }
              placeholder={t('placeholder')}
              onChange={(event) => setQuery(event.target.value)}
            />
            {isLoading && debounced ? (
              <Spinner size="sm" />
            ) : hotel ? (
              <button
                type="button"
                onClick={() => onChange(null)}
                aria-label={t('clear')}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-50 hover:text-slate-600"
              >
                <IconX className="size-4" />
              </button>
            ) : (
              <ComboboxButton aria-label={t('open')}>
                <IconSelector className="size-4 text-slate-400" />
              </ComboboxButton>
            )}
          </div>

          <ComboboxOptions className="absolute z-20 mt-2 max-h-72 w-full overflow-auto rounded-xl bg-white py-1 shadow-lg ring-1 ring-black/5 empty:hidden">
            {searched && !hotels?.length && (
              <p className="px-4 py-2 text-sm text-slate-500">
                {t('noResults')}
              </p>
            )}
            {hotels?.map((option) => (
              <ComboboxOption
                key={option.id}
                value={option}
                className="cursor-pointer px-4 py-2 text-sm data-[focus]:bg-slate-100"
              >
                <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <bdi className="font-medium text-slate-800">{option.name}</bdi>
                  {[option.nameFa, option.nameEn]
                    .filter((name) => name && name !== option.name)
                    .map((name) => (
                      <bdi key={name} className="text-slate-500">
                        {name}
                      </bdi>
                    ))}
                  {option.stars !== null && (
                    <span className="text-xs text-amber-700">
                      {t('stars', { count: option.stars })}
                    </span>
                  )}
                  {option.status === 'pending' && (
                    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700 ring-1 ring-amber-100">
                      {pendingLabel}
                    </span>
                  )}
                </span>
                <span className="mt-0.5 block text-xs text-slate-500">
                  {place(option)}
                </span>
              </ComboboxOption>
            ))}
            {searched && !canPropose && (
              <p className="border-t border-slate-100 px-4 py-2.5 text-xs leading-5 text-slate-500">
                {t('addOnHotelsPage')}
              </p>
            )}
            {searched && canPropose && (
              <ComboboxOption
                value={{ propose: debounced }}
                className="flex cursor-pointer items-center gap-2 border-t border-slate-100 px-4 py-2.5 text-sm font-medium text-slate-700 data-[focus]:bg-slate-100"
              >
                <IconPlus className="size-4 shrink-0" />
                {t('propose', { name: debounced })}
              </ComboboxOption>
            )}
          </ComboboxOptions>
        </div>
      </Combobox>

      {hotel ? (
        <p className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
          <span>{place(hotel)}</span>
          {hotel.status === 'pending' && (
            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700 ring-1 ring-amber-100">
              {pendingLabel}
            </span>
          )}
          {textDiffers && <span>{t('savedAs', { name: savedName })}</span>}
        </p>
      ) : savedName.trim() ? (
        <p className="text-xs leading-5 text-amber-700">
          {t('unlinked', { name: savedName })}
        </p>
      ) : hideHint ? null : (
        <p className="text-xs leading-5 text-slate-500">{t('hint')}</p>
      )}

      {canPropose && proposing !== undefined && (
        <ProposeHotel
          key={proposing}
          idPrefix={inputId}
          initialName={proposing}
          initialCity={destinationCity ?? null}
          onCancel={() => setProposing(undefined)}
          onProposed={(proposed) => {
            setProposing(undefined);
            onChange(proposed);
          }}
        />
      )}
    </div>
  );
}

/**
 * Name and city are all a proposal asks: the rest is the catalog's job once
 * an admin reviews it. The city is required because two hotels of one name
 * are told apart by it.
 */
function ProposeHotel({
  idPrefix,
  initialName,
  initialCity,
  onCancel,
  onProposed,
}: {
  idPrefix: string;
  initialName: string;
  initialCity: LocationCity | null;
  onCancel: () => void;
  onProposed: (hotel: CatalogHotel) => void;
}) {
  const t = useTranslations('common.hotelPicker');
  const errorMessage = useApiErrorMessage();
  const [name, setName] = useState(initialName);
  const [city, setCity] = useState<LocationCity | null>(initialCity);
  const [errors, setErrors] = useState<{
    name?: string;
    city?: string;
    form?: string;
  }>({});
  const [isSaving, setSaving] = useState(false);

  const submit = async () => {
    const found = {
      name: name.trim() ? undefined : t('needName'),
      city: city ? undefined : t('needCity'),
    };
    setErrors(found);
    if (found.name || found.city) return;

    setSaving(true);
    try {
      onProposed(await proposeHotel(name.trim(), city!.id));
    } catch (caught) {
      setErrors({ form: errorMessage(caught, t('proposeFailed')) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      aria-labelledby={`${idPrefix}-propose-title`}
      className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4"
    >
      <div>
        <h4
          id={`${idPrefix}-propose-title`}
          className="font-medium text-slate-800"
        >
          {t('proposeTitle')}
        </h4>
        <p className="mt-0.5 text-xs leading-6 text-slate-600">
          {t('proposeHint')}
        </p>
      </div>
      <Input
        packageId={`${idPrefix}-propose-name`}
        dir="auto"
        label={t('proposeName')}
        value={name}
        maxLength={200}
        error={errors.name}
        onChange={(event) => setName(event.target.value)}
      />
      <div>
        <label
          htmlFor={`${idPrefix}-propose-city`}
          className="mb-2 block font-medium text-slate-700"
        >
          {t('proposeCity')}
        </label>
        <CitySelect
          inputId={`${idPrefix}-propose-city`}
          value={city}
          onChange={setCity}
          error={errors.city}
        />
      </div>
      {errors.form && (
        <p role="alert" className="text-sm text-rose-600">
          {errors.form}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={submit} disabled={isSaving}>
          {isSaving ? t('proposing') : t('proposeSubmit')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={onCancel}
          className="border-slate-200 text-slate-600 hover:bg-white"
        >
          {t('proposeCancel')}
        </Button>
      </div>
    </section>
  );
}
