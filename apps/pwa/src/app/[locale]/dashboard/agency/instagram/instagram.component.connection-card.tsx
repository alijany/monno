'use client';

import { Link } from '@/i18n/i18n.navigation';
import { cn } from '@/libs/style/style.util.helpers';
import { Button } from '@/ui/atoms';
import { ConfirmModal } from '@/ui/molecules/confirm-modal';
import {
  IconAlertTriangle,
  IconBrandInstagram,
  IconCircleCheckFilled,
  IconClockExclamation,
  IconPlugConnected,
  IconPlugConnectedX,
  IconShieldLock,
} from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'react-toastify';
import { useDisconnectInstagram, useInstagramAuthorizeUrl } from './instagram.api';
import { InstagramAccount } from './instagram.types';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';

/**
 * What the agency actually gets, in their words rather than Meta's scope names.
 * Shown *before* connecting: the authorize screen asks for five permissions and
 * an agency handing over its most valuable asset deserves to know why.
 */
const CAPABILITY_KEYS = [
  'capabilityPublish',
  'capabilityReply',
  'capabilityInsights',
] as const;

export function InstagramConnectionCard({
  account,
  hasAgency,
  onChanged,
}: {
  account: InstagramAccount | null;
  hasAgency: boolean;
  onChanged: () => void;
}) {
  const t = useTranslations('dashboard.instagram.card');
  const errorMessage = useApiErrorMessage();
  const format = useFormatter();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const { submit: requestUrl, isLoading: isRedirecting } =
    useInstagramAuthorizeUrl();
  const { submit: disconnect, isLoading: isDisconnecting } =
    useDisconnectInstagram();

  const startConnect = async () => {
    try {
      const { url } = await requestUrl({});
      // Full navigation, not a fetch: the agency has to authorize on Meta.
      window.location.href = url;
    } catch (error) {
      toast.error(errorMessage(error, t('connectError')));
    }
  };

  const handleDisconnect = async () => {
    try {
      await disconnect();
      setConfirmOpen(false);
      onChanged();
      toast.success(t('disconnected'));
    } catch (error) {
      toast.error(errorMessage(error, t('disconnectError')));
    }
  };

  if (!hasAgency) {
    return <AgencyFirstNotice />;
  }

  if (!account || account.status === 'revoked') {
    return (
      <DisconnectedCard onConnect={startConnect} isLoading={isRedirecting} />
    );
  }

  const isExpired = account.status === 'expired';
  const needsReconnect =
    isExpired || account.expiringSoon || account.missingScopes.length > 0;

  return (
    <>
      <section className="rounded-3xl border border-slate-200/70 bg-white p-5 lg:p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <span
              className={cn(
                'flex size-12 items-center justify-center rounded-2xl',
                isExpired
                  ? 'bg-slate-100 text-slate-400'
                  : 'bg-gradient-to-br from-fuchsia-500 to-orange-400 text-white',
              )}
            >
              <IconBrandInstagram className="size-7" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-900" dir="ltr">
                  @{account.username}
                </span>
                <StatusPill account={account} />
              </div>
              <p className="mt-0.5 text-sm text-slate-500">
                {account.accountType
                  ? account.accountType.toLowerCase() === 'business'
                    ? t('businessAccount')
                    : t('accountTypeNamed', { type: account.accountType })
                  : t('connectedAccount')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {needsReconnect && (
              <Button
                size="sm"
                onClick={startConnect}
                disabled={isRedirecting}
                className="gap-1.5"
              >
                <IconPlugConnected className="size-4" />
                {isRedirecting ? t('redirecting') : t('reconnect')}
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={() => setConfirmOpen(true)}
              className="gap-1.5 border-slate-200 text-slate-600 hover:bg-slate-50"
            >
              <IconPlugConnectedX className="size-4" />
              {t('disconnect')}
            </Button>
          </div>
        </div>

        {/*
          The health line. A long-lived token dies after ~۶۰ روز, and a token
          that dies unnoticed is a scheduled post that silently fails — so
          expiry is stated plainly instead of being discovered later.
        */}
        <div className="mt-5 border-t border-slate-100 pt-4">
          {isExpired ? (
            <Notice
              tone="danger"
              icon={<IconAlertTriangle className="size-5 shrink-0" />}
              title={t('expiredTitle')}
              body={t('expiredBody')}
            />
          ) : account.expiringSoon ? (
            <Notice
              tone="warning"
              icon={<IconClockExclamation className="size-5 shrink-0" />}
              title={t('expiringTitle', {
                when: expiryPhrase(t, format, account.expiresInDays),
              })}
              body={t('expiringBody')}
            />
          ) : (
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <IconCircleCheckFilled className="size-4 text-emerald-500" />
                {t('healthy')}
              </span>
              {account.expiresInDays !== null && (
                <span>
                  {t('validForDays', {
                    days: format.number(account.expiresInDays),
                  })}
                </span>
              )}
              <span>
                {t('activeScopes', {
                  count: format.number(account.scopes.length),
                })}
              </span>
            </div>
          )}

          {account.missingScopes.length > 0 && !isExpired && (
            <Notice
              className="mt-3"
              tone="warning"
              icon={<IconAlertTriangle className="size-5 shrink-0" />}
              title={t('missingScopesTitle')}
              body={t('missingScopesBody')}
            />
          )}
        </div>
      </section>

      <ConfirmModal
        isOpen={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={handleDisconnect}
        title={t('disconnectTitle')}
        message={
          isDisconnecting
            ? t('disconnectPending')
            : t('disconnectMessage', { username: account.username })
        }
        confirmButtonText={t('disconnect')}
      />
    </>
  );
}

function DisconnectedCard({
  onConnect,
  isLoading,
}: {
  onConnect: () => void;
  isLoading: boolean;
}) {
  const t = useTranslations('dashboard.instagram.card');

  return (
    <section className="rounded-3xl border border-slate-200/70 bg-white p-5 lg:p-6 shadow-sm">
      <div className="flex items-start gap-4">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-fuchsia-500 to-orange-400 text-white">
          <IconBrandInstagram className="size-7" />
        </span>
        <div className="grow">
          <h2 className="font-bold text-slate-900">{t('connectTitle')}</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">
            {t('connectBody')}
          </p>

          <ul className="mt-4 space-y-2">
            {CAPABILITY_KEYS.map((key) => (
              <li
                key={key}
                className="flex items-center gap-2 text-sm text-slate-600"
              >
                <IconCircleCheckFilled className="size-4 shrink-0 text-emerald-500" />
                {t(key)}
              </li>
            ))}
          </ul>

          <Button
            onClick={onConnect}
            disabled={isLoading}
            className="mt-5 gap-2"
          >
            <IconBrandInstagram className="size-5" />
            {isLoading ? t('connectRedirecting') : t('connectAction')}
          </Button>

          {/* Account safety is the first objection every agency raises. */}
          <p className="mt-4 flex items-start gap-2 text-xs leading-5 text-slate-500">
            <IconShieldLock className="mt-0.5 size-4 shrink-0" />
            {t('passwordNote')}
          </p>
        </div>
      </div>
    </section>
  );
}

function AgencyFirstNotice() {
  const t = useTranslations('dashboard.instagram.card');

  return (
    <section className="rounded-3xl border border-dashed border-slate-300 bg-white p-6 text-center">
      <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
        <IconBrandInstagram className="size-7" />
      </span>
      <h2 className="mt-4 font-bold text-slate-900">
        {t('agencyFirstTitle')}
      </h2>
      <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-slate-600">
        {t('agencyFirstBody')}
      </p>
      <Link href="/dashboard/agency" className="mt-4 inline-block">
        <Button size="sm">{t('agencyFirstAction')}</Button>
      </Link>
    </section>
  );
}

function StatusPill({ account }: { account: InstagramAccount }) {
  const t = useTranslations('dashboard.instagram.card');
  const tone =
    account.status === 'expired'
      ? 'bg-red-50 text-red-600 ring-red-100'
      : account.expiringSoon
        ? 'bg-amber-50 text-amber-700 ring-amber-100'
        : 'bg-emerald-50 text-emerald-600 ring-emerald-100';

  const label =
    account.status === 'expired'
      ? t('statusExpired')
      : account.expiringSoon
        ? t('statusExpiringSoon')
        : t('statusConnected');

  return (
    <span
      className={cn(
        'rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1',
        tone,
      )}
    >
      {label}
    </span>
  );
}

function Notice({
  tone,
  icon,
  title,
  body,
  className,
}: {
  tone: 'warning' | 'danger';
  icon: React.ReactNode;
  title: string;
  body: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex items-start gap-3 rounded-2xl p-3.5',
        tone === 'danger'
          ? 'bg-red-50 text-red-700'
          : 'bg-amber-50 text-amber-800',
        className,
      )}
    >
      {icon}
      <div>
        <p className="text-sm font-semibold">{title}</p>
        <p className="mt-0.5 text-xs leading-5 opacity-90">{body}</p>
      </div>
    </div>
  );
}

/**
 * "today" reads better than "in 0 days" on the last day of a token's life.
 * Takes the translator and formatter rather than reaching for a locale itself,
 * so the digits follow the reader's language like every other number here.
 */
function expiryPhrase(
  t: ReturnType<typeof useTranslations<'dashboard.instagram.card'>>,
  format: ReturnType<typeof useFormatter>,
  days: number | null,
): string {
  if (days === null) return t('expirySoon');
  if (days <= 0) return t('expiryToday');
  return t('expiryInDays', { days: format.number(days) });
}
