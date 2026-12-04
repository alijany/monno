'use client';

import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { Button } from '@/ui/atoms';
import { DataView } from '@/ui/molecules';
import { IconLink, IconSearch } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { FormEvent, useState } from 'react';
import { toast } from 'react-toastify';
import { approveHotel, linkHotel, useLinkCandidates } from './hotels.api';
import { HotelPlace, hotelOtherNames } from './hotels.component.list';
import { AdminHotelDetail } from './hotels.types';

/**
 * The decision on an agency's proposal
 * (docs/engine/tour-variants-and-pricing.md §8): share it as a new property,
 * or link it to the hotel the catalog already has under another spelling. Either way the agency's tour options keep their saved text, id,
 * capacity and order snapshots; linking only moves their hotel link.
 */
export function HotelReview({
  hotel,
  onDecided,
}: {
  hotel: AdminHotelDetail;
  onDecided: () => void;
}) {
  const t = useTranslations('dashboard.hotels.review');

  if (hotel.status === 'linked' && hotel.linkedTo) {
    return (
      <p className="rounded-2xl bg-slate-50 p-4 text-sm leading-6 text-slate-600">
        {t('linkedNote', { name: hotel.linkedTo.name, id: hotel.linkedTo.id })}
      </p>
    );
  }
  if (hotel.status !== 'pending') return null;
  return <PendingReview hotel={hotel} onDecided={onDecided} />;
}

function PendingReview({
  hotel,
  onDecided,
}: {
  hotel: AdminHotelDetail;
  onDecided: () => void;
}) {
  const t = useTranslations('dashboard.hotels.review');
  const errorMessage = useApiErrorMessage();
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [confirming, setConfirming] = useState<number>();
  const [isDeciding, setDeciding] = useState(false);
  const [error, setError] = useState<string>();
  const candidates = useLinkCandidates(hotel, q);
  const agency = hotel.proposedBy?.name ?? '—';

  const decide = async (action: () => Promise<unknown>, done: string) => {
    setDeciding(true);
    setError(undefined);
    try {
      await action();
      toast.success(done);
      onDecided();
    } catch (caught) {
      setError(errorMessage(caught, t('failed')));
    } finally {
      setDeciding(false);
    }
  };

  const find = (event: FormEvent) => {
    event.preventDefault();
    setConfirming(undefined);
    setQ(search.trim());
  };

  return (
    <section
      aria-labelledby="hotel-review-title"
      className="space-y-4 rounded-2xl border border-sky-200 bg-sky-50/60 p-4"
    >
      <div>
        <h3 id="hotel-review-title" className="font-semibold text-slate-900">
          {t('title', { agency })}
        </h3>
        <p className="mt-1 text-sm leading-6 text-slate-600">
          {t('hint', { agency })}
        </p>
      </div>

      <Button
        type="button"
        size="sm"
        className="min-h-11"
        disabled={isDeciding}
        onClick={() => decide(() => approveHotel(hotel.id), t('approved'))}
      >
        {t('approve')}
      </Button>

      <div className="space-y-3 border-t border-sky-100 pt-4">
        <div>
          <h4 className="font-medium text-slate-800">{t('linkTitle')}</h4>
          <p className="mt-0.5 text-sm leading-6 text-slate-600">
            {t('linkHint')}
          </p>
        </div>
        <form
          onSubmit={find}
          className="flex overflow-hidden rounded-xl border border-line bg-white focus-within:ring-1 focus-within:ring-primary"
        >
          <label htmlFor="hotel-link-search" className="sr-only">
            {t('search')}
          </label>
          <input
            id="hotel-link-search"
            type="search"
            dir="auto"
            maxLength={120}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('searchPlaceholder')}
            className="min-w-0 flex-1 bg-transparent px-3 py-2.5 text-sm outline-none"
          />
          <button
            type="submit"
            className="min-w-11 px-3 text-slate-500 hover:bg-slate-50"
            aria-label={t('search')}
          >
            <IconSearch className="size-5" />
          </button>
        </form>

        <p className="text-xs text-slate-500">
          {t(q ? 'searchResults' : 'sameNameResults')}
        </p>
        <DataView
          variant="inline"
          data={candidates.data}
          error={candidates.error}
          isLoading={candidates.isLoading}
          isEmpty={(found) => !found?.length}
          emptyMessage={t(q ? 'noResults' : 'noSameName')}
          onRetry={candidates.refresh}
        >
          <ul className="divide-y divide-line rounded-xl bg-white">
            {candidates.data?.map((candidate) => (
              <li
                key={candidate.id}
                className="flex flex-wrap items-center gap-3 px-3 py-2.5 text-sm"
              >
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap gap-x-2">
                    <span dir="auto" className="font-medium text-slate-900">
                      {candidate.name}
                    </span>
                    {hotelOtherNames(candidate).map((name) => (
                      <span key={name} dir="auto" className="text-slate-600">
                        {name}
                      </span>
                    ))}
                    <span className="text-slate-500">
                      {t('id', { id: candidate.id })}
                    </span>
                  </p>
                  <p className="mt-0.5 text-slate-600">
                    <HotelPlace hotel={candidate} />
                  </p>
                </div>
                {confirming === candidate.id ? (
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      size="sm"
                      className="min-h-11"
                      disabled={isDeciding}
                      onClick={() =>
                        decide(
                          () => linkHotel(hotel.id, candidate.id),
                          t('linked', { name: candidate.name }),
                        )
                      }
                    >
                      {t('confirmLink')}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="min-h-11"
                      onClick={() => setConfirming(undefined)}
                    >
                      {t('cancel')}
                    </Button>
                  </div>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="min-h-11 gap-1.5"
                    onClick={() => setConfirming(candidate.id)}
                    aria-label={t('linkLabel', { name: candidate.name })}
                  >
                    <IconLink className="size-4" />
                    {t('link')}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </DataView>
      </div>

      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
    </section>
  );
}
