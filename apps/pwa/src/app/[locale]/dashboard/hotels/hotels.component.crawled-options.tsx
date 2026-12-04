'use client';

import { Link } from '@/i18n/i18n.navigation';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { Button, Input } from '@/ui/atoms';
import { DataView, Pagination } from '@/ui/molecules';
import { IconExternalLink } from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'react-toastify';
import {
  confirmCrawledHotel,
  useAdminHotels,
  useUnmatchedTourOptions,
} from './hotels.api';
import { HotelPlace } from './hotels.component.list';
import {
  HOTEL_MATCH_REASONS,
  HotelMatchReason,
  HotelSuggestion,
  UnmatchedHotelGroup,
} from './hotels.types';

const PAGE_SIZE = 20;

/**
 * Crawled tour options the catalog could not link
 * (docs/engine/tour-variants-and-pricing.md §Crawl matching). Each row keeps the
 * text the agency's site printed, so the admin can add it as a reviewed
 * spelling or fix the tour's destination; the next crawl then links the
 * option in place.
 */
export function CrawledOptionsPanel() {
  const id = Number(useSearchParams().get('variantId'));
  const focusedVariantId =
    Number.isSafeInteger(id) && id > 0 && id <= 2_147_483_647 ? id : undefined;
  return (
    <CrawledOptionsList
      key={focusedVariantId ?? 'all'}
      focusedVariantId={focusedVariantId}
    />
  );
}

function CrawledOptionsList({
  focusedVariantId,
}: {
  focusedVariantId?: number;
}) {
  const t = useTranslations('dashboard.hotels.crawled');
  const [reason, setReason] = useState<HotelMatchReason>();
  const [page, setPage] = useState(0);
  const { data, error, isLoading, refresh } = useUnmatchedTourOptions({
    reason,
    variantId: focusedVariantId,
    limit: PAGE_SIZE,
    offset: page * PAGE_SIZE,
  });

  return (
    <div className="flex grow flex-col gap-4 overflow-auto">
      <header className="rounded-2xl border border-line bg-white p-4 lg:p-5">
        <Link
          href="/dashboard/hotels"
          className="text-sm font-medium text-primary underline"
        >
          {t('back')}
        </Link>
        <h1 className="mt-2 text-xl font-bold text-slate-900 lg:text-2xl">
          {t('title')}
        </h1>
        <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-600">
          {t('intro')}
        </p>
      </header>

      <section className="space-y-4 rounded-2xl border border-line bg-white p-4 lg:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {focusedVariantId ? (
            <Link
              href="/dashboard/hotels/crawled-options"
              className="text-sm font-semibold text-primary underline"
            >
              {t('allGroups')}
            </Link>
          ) : (
            <div className="w-full sm:w-72">
              <label htmlFor="crawled-reason-filter" className="sr-only">
                {t('reasonFilter')}
              </label>
              <select
                id="crawled-reason-filter"
                className="min-h-11 w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                value={reason ?? ''}
                onChange={(event) => {
                  setReason(
                    (event.target.value || undefined) as
                      | HotelMatchReason
                      | undefined,
                  );
                  setPage(0);
                }}
              >
                <option value="">{t('anyReason')}</option>
                {HOTEL_MATCH_REASONS.map((value) => (
                  <option key={value} value={value}>
                    {t(`reasons.${value}.label`)}
                  </option>
                ))}
              </select>
            </div>
          )}
          {data && (
            <p className="text-sm text-slate-600">
              {t('groupResults', {
                groups: data.total,
                options: data.optionCount,
              })}
            </p>
          )}
        </div>

        <DataView
          data={data}
          error={error}
          isLoading={isLoading}
          isEmpty={(loaded) => !loaded?.items.length}
          emptyMessage={t(
            focusedVariantId
              ? 'focusedEmpty'
              : reason
              ? 'filteredEmpty'
              : 'empty',
          )}
          errorTitle={t('dataError.title')}
          errorMessage={t('dataError.message')}
          retryText={t('dataError.retry')}
          onRetry={refresh}
        >
          {data && (
            <>
              <ul className="divide-y divide-line">
                {data.items.map((option) => (
                  <CrawledOption
                    key={option.variantId}
                    option={option}
                    openForReview={!!focusedVariantId}
                    onConfirmed={refresh}
                  />
                ))}
              </ul>
              <div className="pt-6">
                <Pagination
                  itemPerPage={PAGE_SIZE}
                  page={page + 1}
                  totalCount={data.total}
                  onNavigate={(next) => {
                    setPage(next - 1);
                    return '#';
                  }}
                />
              </div>
            </>
          )}
        </DataView>
      </section>
    </div>
  );
}

function CrawledOption({
  option,
  onConfirmed,
  openForReview,
}: {
  option: UnmatchedHotelGroup;
  onConfirmed: () => void;
  openForReview: boolean;
}) {
  const t = useTranslations('dashboard.hotels.crawled');
  const format = useFormatter();
  const [reviewOpened, setReviewOpened] = useState(openForReview);
  const { tour } = option;

  return (
    <li className="space-y-3 py-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs text-slate-500">{t('sourceText')}</p>
          <p className="font-semibold text-slate-900">
            {option.hotelText ? (
              <bdi>{option.hotelText}</bdi>
            ) : (
              t('noHotelText')
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-700">
            {t('occurrences', { count: option.occurrences })}
          </span>
          <span
            className={
              option.confirmedHotel
                ? 'rounded-full bg-emerald-50 px-2.5 py-1 font-medium text-emerald-800'
                : 'rounded-full bg-amber-50 px-2.5 py-1 font-medium text-amber-900'
            }
          >
            {option.confirmedHotel
              ? t('waitingForCrawl')
              : t(`reasons.${option.reason}.label`)}
          </span>
        </div>
      </div>
      {option.confirmedHotel ? (
        <p className="text-sm text-emerald-800">
          {t('confirmedName', { name: option.confirmedHotel.name })}
        </p>
      ) : option.canConfirm && option.city ? (
        <details
          className="rounded-xl border border-line bg-canvas"
          open={reviewOpened}
          onToggle={(event) => {
            setReviewOpened(event.currentTarget.open);
          }}
        >
          <summary className="cursor-pointer rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-900 hover:text-primary focus-visible:ring-2 focus-visible:ring-primary">
            {option.suggestions.length
              ? t('reviewSuggestions', { count: option.suggestions.length })
              : t('chooseHotel')}
          </summary>
          {reviewOpened && (
            <ReviewHotel
              option={option}
              cityId={option.city.id}
              onConfirmed={onConfirmed}
            />
          )}
        </details>
      ) : option.suggestionReason === 'duplicate' ? (
        <div className="space-y-2 rounded-xl border border-line bg-canvas p-3 text-sm text-slate-700">
          <p>{t('suggestion.duplicate')}</p>
          <ul className="space-y-1">
            {option.suggestions.map((hotel) => (
              <li key={hotel.id}>
                <bdi>{hotel.name}</bdi>
                {hotel.address && (
                  <>
                    {' '}
                    · <bdi>{hotel.address}</bdi>
                  </>
                )}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="text-sm leading-6 text-slate-600">
          {t(`reasons.${option.reason}.hint`)}
        </p>
      )}

      <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        <div className="min-w-0">
          <dt className="text-xs text-slate-500">{t('exampleTour')}</dt>
          <dd className="text-slate-800">
            {tour.sourceUrl ? (
              <a
                href={tour.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-primary underline"
              >
                <bdi>{tour.title ?? t('untitled', { id: tour.id })}</bdi>
                <IconExternalLink className="size-4 shrink-0" aria-hidden />
                <span className="sr-only">{t('opensSource')}</span>
              </a>
            ) : (
              <bdi>{tour.title ?? t('untitled', { id: tour.id })}</bdi>
            )}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs text-slate-500">{t('destination')}</dt>
          <dd className="text-slate-800">
            {tour.destination ? (
              <bdi>{tour.destination}</bdi>
            ) : (
              t('noDestination')
            )}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs text-slate-500">{t('city')}</dt>
          <dd className="text-slate-800">
            {option.city ? (
              <HotelPlace hotel={{ city: option.city }} />
            ) : (
              t('noCity')
            )}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs text-slate-500">{t('seenAt')}</dt>
          <dd className="text-slate-800">
            {format.dateTime(new Date(option.sourceSeenAt), 'short')}
          </dd>
        </div>
      </dl>
    </li>
  );
}

function ReviewHotel({
  option,
  cityId,
  onConfirmed,
}: {
  option: UnmatchedHotelGroup;
  cityId: number;
  onConfirmed: () => void;
}) {
  const t = useTranslations('dashboard.hotels.crawled');
  const errorMessage = useApiErrorMessage();
  const [picked, setPicked] = useState<HotelSuggestion>();
  const [searchOpen, setSearchOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const confirm = async () => {
    if (!picked || !option.hotelText) return;
    setBusy(true);
    try {
      await confirmCrawledHotel(option.variantId, {
        cityId,
        hotelId: picked.id,
        hotelText: option.hotelText,
      });
      toast.success(t('aliasSaved'));
      onConfirmed();
    } catch (error) {
      toast.error(errorMessage(error, t('approvalError')));
    } finally {
      setBusy(false);
    }
  };

  const radioName = `crawled-hotel-${option.variantId}`;
  return (
    <div className="space-y-3 border-t border-line p-3">
      {option.suggestionReason && !!option.suggestions.length && (
        <p className="text-sm text-slate-600">
          {t(`suggestion.${option.suggestionReason}`)}
        </p>
      )}
      {!!option.suggestions.length && (
        <fieldset className="space-y-2" disabled={busy}>
          <legend className="sr-only">{t('chooseHotel')}</legend>
          {option.suggestions.map((hotel) => (
            <HotelChoice
              key={hotel.id}
              hotel={hotel}
              radioName={radioName}
              checked={picked?.id === hotel.id}
              onPick={setPicked}
            />
          ))}
        </fieldset>
      )}
      {!option.suggestions.length || searchOpen ? (
        <HotelReviewSearch
          cityId={cityId}
          exclude={option.suggestions.map(({ id }) => id)}
          radioName={radioName}
          picked={picked?.id}
          onPick={setPicked}
          disabled={busy}
        />
      ) : (
        <Button
          size="sm"
          variant="outline"
          type="button"
          onClick={() => setSearchOpen(true)}
        >
          {t('searchOther')}
        </Button>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          type="button"
          disabled={!picked || busy}
          onClick={() => void confirm()}
        >
          {busy ? t('savingAlias') : t('confirmAlias')}
        </Button>
        {picked && (
          <p className="text-sm text-slate-600">
            {t('pickedHotel', { name: picked.name })}
          </p>
        )}
      </div>
    </div>
  );
}

function HotelChoice({
  hotel,
  radioName,
  checked,
  onPick,
}: {
  hotel: HotelSuggestion;
  radioName: string;
  checked: boolean;
  onPick: (hotel: HotelSuggestion) => void;
}) {
  const t = useTranslations('dashboard.hotels.crawled');
  return (
    <label
      className={`flex min-h-11 cursor-pointer items-start gap-2 rounded-lg border bg-white px-3 py-2.5 ${
        checked ? 'border-primary' : 'border-line'
      }`}
    >
      <input
        type="radio"
        name={radioName}
        checked={checked}
        onChange={() => onPick(hotel)}
        className="mt-1 shrink-0 accent-primary"
      />
      <span className="min-w-0 text-sm">
        <bdi className="font-semibold text-slate-900">{hotel.name}</bdi>
        <span className="ms-2 text-xs text-slate-600">
          {t(`hotelOrigin.${hotel.origin}`)}
        </span>
        {hotel.address && (
          <bdi className="block break-words text-xs leading-5 text-slate-600">
            {hotel.address}
          </bdi>
        )}
      </span>
    </label>
  );
}

function HotelReviewSearch({
  cityId,
  exclude,
  radioName,
  picked,
  onPick,
  disabled,
}: {
  cityId: number;
  exclude: number[];
  radioName: string;
  picked?: number;
  onPick: (hotel: HotelSuggestion) => void;
  disabled: boolean;
}) {
  const t = useTranslations('dashboard.hotels.crawled');
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const hotels = useAdminHotels({
    cityId,
    q: query || undefined,
    status: 'approved',
    limit: 8,
  });
  const options = hotels.data?.items.filter(({ id }) => !exclude.includes(id));
  return (
    <>
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          setQuery(text.trim());
        }}
      >
        <div className="min-w-44 flex-1">
          <Input
            packageId={`${radioName}-search`}
            label={t('searchOther')}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        </div>
        <Button
          type="submit"
          size="sm"
          variant="outline"
          disabled={!text.trim() || disabled}
        >
          {t('searchAction')}
        </Button>
      </form>
      {query && (
        <DataView
          variant="inline"
          data={options}
          error={hotels.error}
          isLoading={hotels.isLoading}
          isEmpty={(items) => !items.length}
          emptyMessage={t('noSearchResults')}
          onRetry={hotels.refresh}
        >
          <fieldset className="space-y-2" disabled={disabled}>
            <legend className="sr-only">{t('chooseHotel')}</legend>
            {options?.map((hotel) => (
              <HotelChoice
                key={hotel.id}
                hotel={hotel}
                radioName={radioName}
                checked={picked === hotel.id}
                onPick={onPick}
              />
            ))}
          </fieldset>
        </DataView>
      )}
    </>
  );
}
