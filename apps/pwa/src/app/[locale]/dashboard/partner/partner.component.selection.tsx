'use client';

import { Link } from '@/i18n/i18n.navigation';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { cn } from '@/libs/style/style.util.helpers';
import { Button } from '@/ui/atoms';
import { DataView } from '@/ui/molecules';
import { ConfirmModal } from '@/ui/molecules/confirm-modal';
import {
  IconAlertTriangle,
  IconArrowDown,
  IconArrowUp,
  IconListCheck,
  IconTrash,
} from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'react-toastify';
import { useChangeSelection, usePartnerSelections } from './partner.api';
import {
  BookingPathBadge,
  EarningsBox,
  PriceLine,
  TourThumb,
} from './partner.component.offers';
import { ShareTourButton } from './partner.component.storefront';
import { usePartnerTourFormat } from './partner.format';
import { PartnerSelectionItem } from './partner.types';

/**
 * The tours on the partner's storefront, in storefront order (E10-3) — the
 * first section of the storefront page. Reordering sends the whole list, so
 * the server can refuse an order built on a stale copy. Rows that stopped
 * being available stay, muted, with the reason.
 */
export function StorefrontTours({
  slug,
}: {
  /** The partner's storefront slug, for the per-tour storefront links. */
  slug: string;
}) {
  const t = useTranslations('partner.selection');
  const { data, error, isLoading, refresh } = usePartnerSelections();
  const change = useChangeSelection();
  const errorMessage = useApiErrorMessage();
  const items = data?.items ?? [];
  // Removing an unavailable row cannot be undone while it is unlisted — the
  // catalog no longer offers it — so only that removal asks first.
  const [confirming, setConfirming] = useState<PartnerSelectionItem | null>(
    null,
  );
  const remove = (item: PartnerSelectionItem) =>
    run({ action: 'unselect', offerId: item.offerId }, t('toast.removed'));

  const run = async (
    arg: Parameters<typeof change.submit>[0],
    success?: string,
  ) => {
    try {
      await change.submit(arg);
      if (success) toast.success(success);
    } catch (error) {
      toast.error(errorMessage(error, t('errors.change')));
      // A mismatch means this copy is stale; show the current one.
      refresh();
    }
  };

  const move = (index: number, delta: -1 | 1) => {
    const ids = items.map((item) => item.offerId);
    const target = index + delta;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    void run({ action: 'reorder', offerIds: ids });
  };

  return (
    <section aria-labelledby="storefront-tours-title" className="flex flex-col gap-3">
      <div className="px-1">
        <h2 id="storefront-tours-title" className="text-base font-bold text-slate-900">
          {t('title')}
        </h2>
        <p className="mt-1 text-sm leading-6 text-slate-600">{t('intro')}</p>
      </div>

      <DataView
        data={data}
        error={error}
        isLoading={isLoading}
        isEmpty={(value) => !value.items.length}
        onRetry={refresh}
        errorTitle={t('errorTitle')}
        emptyMessage={t('empty')}
        emptyIcon={<IconListCheck className="size-8 text-slate-300" aria-hidden />}
      >
        <ol className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
          {items.map((item, index) => (
            <SelectionRow
              key={item.offerId}
              slug={slug}
              item={item}
              index={index}
              isFirst={index === 0}
              isLast={index === items.length - 1}
              busy={change.isLoading}
              onMove={(delta) => move(index, delta)}
              onRemove={() =>
                item.available ? void remove(item) : setConfirming(item)
              }
            />
          ))}
        </ol>
      </DataView>

      <ConfirmModal
        isOpen={!!confirming}
        onClose={() => setConfirming(null)}
        onConfirm={() => {
          if (confirming) void remove(confirming);
          setConfirming(null);
        }}
        title={t('confirmRemove.title')}
        message={t('confirmRemove.message')}
        confirmButtonText={t('remove')}
      />

      {data && !items.length && (
        <div className="flex justify-center">
          <Link
            href="/dashboard/partner/tours"
            className="flex min-h-11 items-center rounded-lg border border-line bg-white px-4 text-[13px] font-semibold text-slate-700 transition-colors duration-200 hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {t('browseOffers')}
          </Link>
        </div>
      )}
    </section>
  );
}

function SelectionRow({
  slug,
  item,
  index,
  isFirst,
  isLast,
  busy,
  onMove,
  onRemove,
}: {
  slug: string;
  item: PartnerSelectionItem;
  index: number;
  isFirst: boolean;
  isLast: boolean;
  busy: boolean;
  onMove: (delta: -1 | 1) => void;
  onRemove: () => void;
}) {
  const t = useTranslations('partner.selection');
  const format = useFormatter();
  const fmt = usePartnerTourFormat();
  const { tour } = item;
  const headline = fmt.headline(tour);
  const nights = fmt.nights(tour.nights);

  return (
    <li className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start lg:p-5">
      <div className="flex min-w-0 flex-1 gap-3">
        <span
          className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[12px] font-semibold text-slate-600"
          aria-label={t('position', { position: index + 1 })}
        >
          {format.number(index + 1, 'integer')}
        </span>
        <div
          className={cn(
            'hidden size-16 shrink-0 overflow-hidden rounded-xl bg-slate-100 sm:block',
            !item.available && 'opacity-60',
          )}
        >
          <TourThumb src={tour.image} alt={headline} />
        </div>
        <div className={cn('flex min-w-0 flex-1 flex-col gap-2', !item.available && 'text-slate-500')}>
          <div className="min-w-0">
            <h3
              dir="auto"
              className={cn(
                'font-semibold leading-snug',
                item.available ? 'text-slate-900' : 'text-slate-500',
              )}
            >
              {headline}
            </h3>
            <p className="mt-0.5 text-[12px] text-slate-500">
              <span>{fmt.dates(tour)}</span>
              {nights && (
                <>
                  <span aria-hidden> · </span>
                  <span>{nights}</span>
                </>
              )}
              <span aria-hidden> · </span>
              <bdi dir="auto">{item.agencyName}</bdi>
            </p>
          </div>

          {item.available ? (
            <div className="flex flex-col items-start gap-2">
              <PriceLine price={item.price} />
              <BookingPathBadge path={item.bookingPath} />
              <div className="max-w-md">
                <EarningsBox
                  earnings={item.earnings}
                  commissionBasisPoints={item.commissionBasisPoints}
                />
              </div>
              {/* Only an available row is on the storefront; an unavailable
                  row's link would 404, so it gets none. */}
              <div>
                <ShareTourButton
                  slug={slug}
                  tourId={tour.id}
                  tourLabel={headline}
                />
              </div>
            </div>
          ) : (
            <p className="flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-[13px] leading-5 text-slate-600">
              <IconAlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden />
              {t('unavailable', {
                reason: t(`reasons.${item.reason ?? 'not_listed'}`),
              })}
            </p>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5 self-end sm:self-start">
        <Button
          variant="outline"
          onClick={() => onMove(-1)}
          disabled={busy || isFirst}
          aria-label={t('moveUp', { tour: headline })}
          className="size-11 !p-0"
        >
          <IconArrowUp className="size-4" aria-hidden />
        </Button>
        <Button
          variant="outline"
          onClick={() => onMove(1)}
          disabled={busy || isLast}
          aria-label={t('moveDown', { tour: headline })}
          className="size-11 !p-0"
        >
          <IconArrowDown className="size-4" aria-hidden />
        </Button>
        <Button
          variant="outline"
          onClick={onRemove}
          disabled={busy}
          aria-label={t('removeAria', { tour: headline })}
          className="min-h-11 gap-1.5 border-red-100 text-red-700 hover:bg-red-50"
        >
          <IconTrash className="size-4" aria-hidden />
          {t('remove')}
        </Button>
      </div>
    </li>
  );
}
