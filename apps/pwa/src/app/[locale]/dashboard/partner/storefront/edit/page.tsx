'use client';

import { RoleProtectedRoute } from '@/components/auth/auth.component.role-protected-route';
import { RouteItems } from '@/components/dashboard/dashboard.constants.route-groups';
import { Link } from '@/i18n/i18n.navigation';
import { DataView } from '@/ui/molecules';
import { IconDeviceDesktop } from '@tabler/icons-react';
import { useLocale, useTranslations } from 'next-intl';
import dynamic from 'next/dynamic';
import { useSyncExternalStore } from 'react';
import { useMyPartner, useMyStorefrontPage } from '../../partner.api';
import type { MyPartner } from '../../partner.types';

/**
 * The storefront page editor (E10-6, brief 031). Full screen, outside the
 * dashboard shell: Puck brings its own header and panels.
 *
 * Loaded in the browser only — the editor has nothing to prerender, and its
 * rich-text parsing runs on the browser's DOM. Below 1024px it is not loaded
 * at all; the page says to use a larger screen instead.
 */
const StorefrontEditor = dynamic(
  () =>
    import('./storefront-editor.component.editor').then(
      (module) => module.StorefrontEditor,
    ),
  { ssr: false },
);

const EDITOR_MIN_WIDTH = 1024;
const WIDE_ENOUGH = `(min-width: ${EDITOR_MIN_WIDTH}px)`;

function useWideEnough(): boolean | null {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(WIDE_ENOUGH);
      query.addEventListener('change', onChange);
      return () => query.removeEventListener('change', onChange);
    },
    () => window.matchMedia(WIDE_ENOUGH).matches,
    () => null,
  );
}

export default function StorefrontEditorPage() {
  return (
    <RoleProtectedRoute allowedRoles={RouteItems.partner.roles}>
      <EditorGate />
    </RoleProtectedRoute>
  );
}

function EditorGate() {
  const t = useTranslations('partner.design');
  const { data, error, isLoading, refresh } = useMyPartner();
  const wide = useWideEnough();
  const partner = data?.partner;

  return (
    <div className="flex min-h-dvh flex-col">
      <DataView data={data} error={error} isLoading={isLoading} onRetry={refresh}>
        {partner?.status !== 'approved' ? (
          <Notice title={t('title')} message={t('notApproved')} />
        ) : wide === null ? null : wide ? (
          <EditorData partner={partner} />
        ) : (
          <SmallScreen />
        )}
      </DataView>
    </div>
  );
}

function EditorData({ partner }: { partner: MyPartner }) {
  const locale = useLocale();
  const { data, error, isLoading, refresh, mutate } = useMyStorefrontPage(locale);

  return (
    <DataView data={data} error={error} isLoading={isLoading} onRetry={refresh}>
      {data && (
        <StorefrontEditor
          partner={partner}
          state={data}
          setState={(next) => void mutate(next, { revalidate: false })}
        />
      )}
    </DataView>
  );
}

function SmallScreen() {
  const t = useTranslations('partner.editor.smallScreen');
  return (
    <Notice
      icon
      title={t('title')}
      message={t('message', { width: EDITOR_MIN_WIDTH })}
    />
  );
}

function Notice({
  title,
  message,
  icon = false,
}: {
  title: string;
  message: string;
  icon?: boolean;
}) {
  const t = useTranslations('partner.editor');
  return (
    <main className="flex grow items-center justify-center bg-canvas p-4">
      <section className="flex w-full max-w-md flex-col items-start gap-3 rounded-2xl border border-line bg-white p-5">
        {icon && (
          <span className="flex size-11 items-center justify-center rounded-xl bg-primary-50 text-primary-700">
            <IconDeviceDesktop className="size-6" aria-hidden />
          </span>
        )}
        <h1 className="text-xl font-bold text-slate-900">{title}</h1>
        <p className="text-sm leading-6 text-slate-600">{message}</p>
        <Link
          href="/dashboard/partner/storefront"
          className="mt-1 inline-flex min-h-11 items-center rounded-lg bg-primary px-4 text-[13px] font-semibold text-primary-ink hover:bg-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          {t('backToDesign')}
        </Link>
      </section>
    </main>
  );
}
