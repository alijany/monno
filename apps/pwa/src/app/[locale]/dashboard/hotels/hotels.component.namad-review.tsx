'use client';

import { CitySelect } from '@/components/locations/locations.component.city-select';
import { Link } from '@/i18n/i18n.navigation';
import { LocationCity } from '@/libs/locations/locations.types';
import { locationDisplayName } from '@/libs/locations/locations.util';
import { Button, Input } from '@/ui/atoms';
import { DataView } from '@/ui/molecules';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { useAdminHotels } from './hotels.api';
import { parseNumber } from './hotels.component.form-modal';
import { NamadEvidence, PinEvidence } from './hotels.component.namad-evidence';
import type { NamadFallbackPin, NamadReview, NamadRow } from './hotels.namad.types';

const FIELD = 'min-h-11 w-full rounded-xl border border-line bg-white px-3 py-2 text-sm text-slate-800';

export function NamadRowDetails({ row }: { row: NamadRow }) {
  const t = useTranslations('dashboard.hotels.namad');
  const reasonText = useTranslations('dashboard.hotels.namad.reasons');
  const locale = useLocale();
  const format = useFormatter();
  const { official, hotel, city, point, pinEvidence } = row;
  const selectedPoint = point ? `${point.latitude}, ${point.longitude}` : '–';
  return (
    <div className="space-y-4">
      {row.reasons.length > 0 && (
        <ul className="list-disc space-y-1 ps-5 text-sm text-amber-900">
          {row.reasons.map((reason) => (
            <li key={reason}>{reasonText(reason as Parameters<typeof reasonText>[0])}</li>
          ))}
        </ul>
      )}
      {!!row.invalidFields?.length && <p className="text-sm">{t('invalidFields')} <bdi>{row.invalidFields.join(', ')}</bdi></p>}
      {official && (
        <div className="grid gap-3 md:grid-cols-2">
          <section className="space-y-2 rounded-xl border border-line p-3">
            <h3 className="font-semibold">{t('official')}</h3>
            <NamadEvidence official={official} />
          </section>
          <section className="space-y-2 rounded-xl border border-line p-3 text-sm text-slate-700">
            <h3 className="font-semibold">{t('catalogValues')}</h3>
            {hotel && (
              <>
                <p dir="auto">{hotel.name} · #{format.number(hotel.id, 'integer')}</p>
                <p dir="auto">{hotel.address || '–'}</p>
                <p dir="auto">{hotel.website || '–'}</p>
                {hotel.stars != null && <p>{t('catalogStars', { stars: hotel.stars })}</p>}
                <p>{t('currentCity', { city: locationDisplayName(hotel.city, locale) })}</p>
                <p dir="ltr" className="text-start">
                  {hotel.latitude == null ? '–' : `${hotel.latitude}, ${hotel.longitude}`}
                </p>
              </>
            )}
            {city && <p>{t('matchedCity', { city: locationDisplayName(city, locale) })}</p>}
            <p>{t('selectedPin')} <bdi dir="ltr">{selectedPoint}</bdi></p>
            {pinEvidence && <PinEvidence evidence={pinEvidence} />}
          </section>
        </div>
      )}
      {row.candidates.length > 1 && (
        <p className="text-sm text-slate-700">
          {t('candidateCities')} {row.candidates.map((candidate) =>
            `${locationDisplayName(candidate, locale)} #${format.number(candidate.id, 'integer')}`,
          ).join(' · ')}
        </p>
      )}
      {row.duplicateIds.length > 0 && (
        <p className="text-sm text-slate-700">
          {t('duplicateHotels')} {row.duplicateIds.map((id) => format.number(id, 'integer')).join(' · ')}
        </p>
      )}
    </div>
  );
}

export function NamadRowReview({
  row, busy, onSave,
}: {
  row: NamadRow;
  busy: boolean;
  onSave: (decision: NamadReview) => void;
}) {
  const t = useTranslations('dashboard.hotels.namad');
  const [city, setCity] = useState<LocationCity | null>(row.city ?? null);
  const [localityEvidence, setLocalityEvidence] = useState(row.decision?.localityEvidence ?? '');
  const [hotelId, setHotelId] = useState(row.decision?.hotelId);
  const [distinct, setDistinct] = useState(row.decision?.confirmDistinct ?? false);
  const decisionPin = row.decision?.pin;
  const previous = typeof decisionPin === 'object' ? decisionPin : undefined;
  const [pin, setPin] = useState(previous ? 'fallback' : typeof decisionPin === 'string' ? decisionPin : '');
  const [fallback, setFallback] = useState({
    source: previous?.source ?? 'hotel',
    latitude: previous?.latitude?.toString() ?? '',
    longitude: previous?.longitude?.toString() ?? '',
    precision: previous?.precision ?? 'property',
    reference: previous?.reference ?? '',
    comparison: previous?.comparison ?? '',
  });
  const cityFields = city && localityEvidence.trim()
    ? { cityId: city.id, localityEvidence: localityEvidence.trim() }
    : {};

  return (
    <form className="mt-4 space-y-3 rounded-xl bg-slate-50 p-4" onSubmit={(event) => {
      event.preventDefault();
      onSave({
        revision: row.revision, ...cityFields, hotelId, confirmDistinct: distinct || undefined,
        pin: pin === 'fallback' ? {
          ...fallback, latitude: parseNumber(fallback.latitude) ?? NaN, longitude: parseNumber(fallback.longitude) ?? NaN,
        } : pin === 'namad' || pin === 'keep' ? pin : undefined,
      });
    }}>
      <fieldset disabled={busy} className="space-y-3">
        <legend className="mb-2 font-semibold">{t('review')}</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="text-sm font-medium" htmlFor={`namad-city-${row.index}`}>{t('city')}</label>
            <CitySelect
              inputId={`namad-city-${row.index}`}
              value={city}
              onChange={(value) => { setCity(value); setLocalityEvidence(''); }}
              countryId={row.countryId}
              provinceId={row.provinceId}
              disabled={!row.countryId || busy}
            />
            <Link href="/dashboard/locations" className="text-sm text-primary underline">{t('manageCities')}</Link>
          </div>
          <Input label={t('localityEvidence')} value={localityEvidence} maxLength={500}
            required={!!city && city.id !== row.city?.id}
            onChange={(event) => setLocalityEvidence(event.target.value)} />
        </div>
        {(!row.hotel?.namadCode || row.duplicateIds.length > 0) && (
          <div className="space-y-2">
            {!row.hotel?.namadCode && (
              <SurvivorSelect id={hotelId} cityId={city?.id} onChange={(id) => {
                setHotelId(id);
                if (id) setDistinct(false);
              }} />
            )}
            {row.duplicateIds.length > 0 || row.reasons.includes('possible_duplicate') ? (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={distinct} disabled={!!hotelId}
                  onChange={(event) => setDistinct(event.target.checked)} />
                {t('distinct')}
              </label>
            ) : null}
          </div>
        )}
        <div className="space-y-1 text-sm font-medium">
          <label htmlFor={`namad-pin-${row.index}`}>{t('pinChoice')}</label>
          <select id={`namad-pin-${row.index}`} className={FIELD} value={pin} onChange={(event) => setPin(event.target.value)}>
            <option value="">{t('pinChoices.default')}</option>
            <option value="keep">{t('pinChoices.keep')}</option>
            <option value="namad">{t('pinChoices.namad')}</option>
            <option value="fallback">{t('pinChoices.fallback')}</option>
          </select>
        </div>
        {pin === 'fallback' && (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-sm font-medium">
              <span>{t('pinSource')}</span>
              <select className={FIELD} value={fallback.source} onChange={(event) =>
                setFallback({ ...fallback, source: event.target.value as NamadFallbackPin['source'] })}>
                {(['hotel', 'agency', 'osm'] as const).map((source) =>
                  <option key={source} value={source}>{t(`pinSources.${source}`)}</option>,
                )}
              </select>
            </label>
            <label className="space-y-1 text-sm font-medium">
              <span>{t('precision')}</span>
              <select className={FIELD} value={fallback.precision} onChange={(event) =>
                setFallback({ ...fallback, precision: event.target.value as NamadFallbackPin['precision'] })}>
                {(['property', 'entrance', 'footprint'] as const).map((precision) =>
                  <option key={precision} value={precision}>{t(`precisions.${precision}`)}</option>,
                )}
              </select>
            </label>
            {(['latitude', 'longitude', 'reference', 'comparison'] as const).map((field) => (
              <Input key={field} label={t(field)} required maxLength={500} value={fallback[field]}
                onChange={(event) => setFallback({ ...fallback, [field]: event.target.value })} />
            ))}
            {fallback.source === 'osm' && (
              <a className="text-sm underline" href="https://www.openstreetmap.org/copyright">{t('osmAttribution')}</a>
            )}
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <Button size="sm" type="submit">{t('saveReview')}</Button>
          <Button size="sm" type="button" variant="outline"
            onClick={() => {
              const { cityId, localityEvidence, hotelId, confirmDistinct, pin } = row.decision ?? {};
              onSave({ revision: row.revision, cityId, localityEvidence, hotelId, confirmDistinct, pin, defer: true });
            }}>
            {t('leavePending')}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}

function SurvivorSelect({
  id, cityId, onChange,
}: { id?: number; cityId?: number; onChange: (id?: number) => void }) {
  const t = useTranslations('dashboard.hotels.namad');
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState<string>();
  const results = useAdminHotels({ cityId, q: search, status: 'approved', source: 'manual', limit: 8 });
  return (
    <div className="space-y-2">
      <div className="flex items-end gap-2">
        <Input label={t('linkHotel')} value={query} maxLength={120} onChange={(event) => setQuery(event.target.value)} />
        <Button size="sm" type="button" variant="outline" onClick={() => setSearch(query.trim())}>
          {t('searchHotels')}
        </Button>
      </div>
      <DataView data={results.data} error={results.error} isLoading={results.isLoading} onRetry={results.refresh}
        isEmpty={(data) => !data?.items.length} emptyMessage={t('noHotels')} variant="inline">
        <div className="flex flex-wrap gap-2">
          {results.data?.items.map((hotel) => (
            <Button key={hotel.id} size="sm" type="button" variant={id === hotel.id ? 'primary' : 'outline'}
              aria-pressed={id === hotel.id} onClick={() => onChange(id === hotel.id ? undefined : hotel.id)}>
              <bdi>{hotel.name} · #{hotel.id}</bdi>
            </Button>
          ))}
        </div>
      </DataView>
      {id && <p className="text-sm">{t('selectedHotel', { id })}</p>}
    </div>
  );
}
