'use client';

import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { Button, ToggleSwitch } from '@/ui/atoms';
import { ConfirmModal } from '@/ui/molecules/confirm-modal';
import { IconArrowDown, IconArrowUp, IconTrash } from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { useDeleteProxyUpstream, useSetProxyUpstreamEnabled } from './proxy.api';
import { UpstreamStatePill } from './proxy.component.status-pill';
import { ProxyUpstream } from './proxy.types';

/**
 * Byte counters through `Intl`, not a hand-rolled `KB/MB` table: the unit style
 * gives the locale its own abbreviation and Persian digits, which is exactly
 * what `toLocaleString('fa-IR')` is banned for doing by hand.
 */
function useBytesFormatter() {
  const format = useFormatter();

  return (bytes: number) => {
    const units = ['byte', 'kilobyte', 'megabyte', 'gigabyte', 'terabyte'];
    let value = bytes;
    let step = 0;

    while (value >= 1024 && step < units.length - 1) {
      value /= 1024;
      step += 1;
    }

    return format.number(value, {
      style: 'unit',
      unit: units[step],
      unitDisplay: 'narrow',
      maximumFractionDigits: step === 0 ? 0 : 1,
    });
  };
}

/**
 * One upstream, as a scannable row.
 *
 * There is no edit affordance and there never can be: the URI is a credential
 * the API refuses to return, so an upstream is replaced by importing a fresh
 * line and removing the dead one — which is also how a subscription refresh
 * actually arrives.
 */
export function UpstreamRow({
  upstream,
  onChanged,
}: {
  upstream: ProxyUpstream;
  onChanged?: () => void;
}) {
  const t = useTranslations('dashboard.proxies.row');
  const format = useFormatter();
  const formatBytes = useBytesFormatter();
  const errorMessage = useApiErrorMessage();

  const setEnabled = useSetProxyUpstreamEnabled(upstream.id);
  const remove = useDeleteProxyUpstream(upstream.id);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [failure, setFailure] = useState<string | undefined>();

  const handleToggle = async (next: boolean) => {
    setFailure(undefined);
    try {
      await setEnabled.submit({ enabled: next });
      onChanged?.();
    } catch (err) {
      setFailure(errorMessage(err, t('toggleFailed')));
    }
  };

  const handleDelete = async () => {
    setConfirmOpen(false);
    setFailure(undefined);
    try {
      await remove.submit(undefined);
      onChanged?.();
    } catch (err) {
      setFailure(errorMessage(err, t('deleteFailed')));
    }
  };

  const busy = setEnabled.isLoading || remove.isLoading;

  return (
    <div className="flex flex-col gap-3 p-4 lg:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-semibold text-slate-900">
            {upstream.remark || upstream.tag}
          </p>
          {/* The endpoint is Latin text in both locales; forcing LTR keeps a
              host:port from being re-ordered around the colon in Persian. */}
          <p
            dir="ltr"
            className="mt-0.5 truncate text-[12px] text-slate-500 ltr:text-left rtl:text-right"
          >
            {upstream.protocol} · {upstream.host}:{upstream.port}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <UpstreamStatePill
            enabled={upstream.enabled}
            selected={upstream.selected}
          />
          <ToggleSwitch
            size="sm"
            checked={upstream.enabled}
            disabled={busy}
            onChange={handleToggle}
            aria-label={t('enabledLabel')}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-slate-500">
        <span className="inline-flex items-center gap-1 tabular-nums">
          <IconArrowUp className="size-3.5" aria-hidden="true" />
          {t('uplink', { value: formatBytes(upstream.uplinkBytes) })}
        </span>
        <span className="inline-flex items-center gap-1 tabular-nums">
          <IconArrowDown className="size-3.5" aria-hidden="true" />
          {t('downlink', { value: formatBytes(upstream.downlinkBytes) })}
        </span>
        <span>
          {upstream.lastSelectedAt
            ? t('lastSelected', {
                time: format.relativeTime(
                  new Date(upstream.lastSelectedAt),
                  new Date(),
                ),
              })
            : t('neverSelected')}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setConfirmOpen(true)}
          disabled={busy}
          className="min-h-11 gap-1.5 text-red-600 hover:text-red-700"
        >
          <IconTrash className="size-4" />
          {remove.isLoading ? t('deleting') : t('delete')}
        </Button>
      </div>

      {failure && (
        <p className="text-[12px] text-red-600" role="alert">
          {failure}
        </p>
      )}

      <ConfirmModal
        isOpen={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={handleDelete}
        title={t('deleteConfirm.title')}
        message={t('deleteConfirm.message', {
          name: upstream.remark || upstream.tag,
        })}
        confirmButtonText={t('deleteConfirm.confirm')}
      />
    </div>
  );
}
