'use client';

import { RoleProtectedRoute } from '@/components/auth/auth.component.role-protected-route';
import { RouteItems } from '@/components/dashboard/dashboard.constants.route-groups';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { Button } from '@/ui/atoms';
import { DataView } from '@/ui/molecules';
import {
  IconAlertTriangle,
  IconPlugConnected,
  IconRefresh,
  IconUpload,
} from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { useProxyUpstreams, useReconcileProxies } from './proxy.api';
import { ImportUpstreamsModal } from './proxy.component.import-modal';
import { UpstreamRow } from './proxy.component.upstream-row';

/**
 * Operator surface for the outbound proxy pool.
 *
 * It exists because upstream state was otherwise invisible: a subscription dies,
 * every Instagram and Telegram call starts failing, and the only way to see
 * which upstreams the sidecar is actually carrying traffic through was an SSH
 * session. Everything here is what the API can honestly report — desired state,
 * the balancer's current pick, and traffic counters. There is no per-upstream
 * health, because the sidecar does not measure one.
 */
export default function ProxiesPage() {
  const t = useTranslations('dashboard.proxies');
  const { data, error, isLoading, refresh } = useProxyUpstreams();
  const reconcile = useReconcileProxies();

  const [importOpen, setImportOpen] = useState(false);
  const [sidecarError, setSidecarError] = useState<string | undefined>();

  /**
   * The panel's only reachability probe. `GET /proxies` deliberately still
   * returns the configured rows when xray is down, so without this a dead
   * sidecar and a healthy-but-empty pool would render identically — the two
   * states an operator must never confuse.
   */
  const probe = async () => {
    try {
      const report = await reconcile.submit(undefined);
      setSidecarError(report.error);
    } catch {
      setSidecarError(t('sidecar.unknownError'));
    }
  };

  // The interval below must be built once. Holding the newest `probe` in a ref
  // is what lets it close over nothing: bind the function itself and every
  // render that changes its identity would tear the timer down and restart it,
  // so the probe would fire on renders and never on the minute.
  const probeRef = useRef(probe);
  useEffect(() => {
    probeRef.current = probe;
  });

  // Matched to the server's own reconcile cadence: this pushes desired state
  // onto the sidecar, so probing faster than the background loop already does
  // would spend `xray` processes to learn nothing new.
  useEffect(() => {
    probeRef.current();
    const id = setInterval(() => probeRef.current(), 60_000);
    return () => clearInterval(id);
  }, []);

  const handleReconcile = async () => {
    await probe();
    refresh();
  };

  const isEmpty = !isLoading && !error && !data?.items.length;

  return (
    <RoleProtectedRoute allowedRoles={RouteItems.proxies.roles}>
      <DashboardLayout>
        <div className="flex grow flex-col gap-4 overflow-hidden">
          <header className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-line bg-white p-4 lg:p-5">
            <div className="min-w-0 grow">
              <h1 className="text-xl font-bold text-slate-900 lg:text-2xl">
                {t('title')}
              </h1>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600">
                {t('intro')}
              </p>
            </div>
            {/* Wraps rather than holds its width: three controls do not fit one
                line at 390px, and the primary action must stay reachable. */}
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={refresh}
                className="min-h-11 gap-1.5"
              >
                <IconRefresh className="size-4" />
                {t('refresh')}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleReconcile}
                disabled={reconcile.isLoading}
                className="min-h-11 gap-1.5"
              >
                <IconPlugConnected className="size-4" />
                {reconcile.isLoading ? t('reconciling') : t('reconcile')}
              </Button>
              <Button
                size="sm"
                onClick={() => setImportOpen(true)}
                className="min-h-11 gap-1.5"
              >
                <IconUpload className="size-4" />
                {t('importAction')}
              </Button>
            </div>
          </header>

          <div className="flex grow flex-col gap-4 overflow-auto rounded-2xl border border-line bg-white p-4 lg:p-5">
            {/* Section-level, above the list: an unreachable sidecar makes the
                rows below stale desired state, not what traffic is doing. */}
            {sidecarError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl bg-red-50 px-3 py-2.5 text-[12px] leading-6 text-red-700"
              >
                <IconAlertTriangle className="mt-0.5 size-4 shrink-0" />
                <span>
                  {t('sidecar.title')}{' '}
                  <span className="text-red-600/80">{t('sidecar.hint')}</span>
                </span>
              </div>
            )}

            <DataView
              data={data}
              error={error}
              isLoading={isLoading}
              className="divide-y divide-line overflow-hidden rounded-2xl border border-line"
              isEmpty={(loaded) => !loaded?.items.length}
              emptyMessage={t('empty.message')}
              errorTitle={t('dataError.title')}
              errorMessage={t('dataError.message')}
              retryText={t('dataError.retry')}
              onRetry={refresh}
            >
              {data?.items.map((upstream) => (
                <UpstreamRow
                  key={upstream.id}
                  upstream={upstream}
                  onChanged={refresh}
                />
              ))}
            </DataView>

            {/* The empty state is the one an operator most needs explained:
                with no upstreams every proxied request fails closed, and the
                only fix is a fresh subscription. */}
            {isEmpty && (
              <div className="flex flex-wrap items-center gap-3 rounded-xl bg-slate-50 px-3 py-2.5 text-[12px] leading-6 text-slate-500">
                <span>{t('empty.hint')}</span>
                <button
                  type="button"
                  onClick={() => setImportOpen(true)}
                  className="font-medium text-primary-700 hover:underline"
                >
                  {t('empty.action')}
                </button>
              </div>
            )}
          </div>
        </div>

        <ImportUpstreamsModal
          isOpen={importOpen}
          onClose={() => setImportOpen(false)}
          onImported={refresh}
        />
      </DashboardLayout>
    </RoleProtectedRoute>
  );
}
