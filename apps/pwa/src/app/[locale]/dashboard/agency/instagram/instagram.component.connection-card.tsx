'use client';

import { Link } from '@/i18n/i18n.navigation';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { cn } from '@/libs/style/style.util.helpers';
import { Button } from '@/ui/atoms';
import { ConfirmModal } from '@/ui/molecules/confirm-modal';
import {
  IconAlertTriangle,
  IconBrandInstagram,
  IconCircleCheckFilled,
  IconClockExclamation,
  IconMessageCircle,
  IconMessages,
  IconPhoto,
  IconPlugConnected,
  IconPlugConnectedX,
  IconRefresh,
  IconShieldLock,
} from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'react-toastify';
import {
  useDisconnectInstagram,
  useInstagramAuthorizeUrl,
  useRepairInstagram,
} from './instagram.api';
import {
  InstagramAccount,
  InstagramCapability,
  InstagramCapabilityName,
  instagramCapabilityTone,
} from './instagram.types';

const CAPABILITY_KEYS = [
  'capabilityPublish',
  'capabilityComments',
  'capabilityMessages',
] as const;

const CAPABILITIES: {
  name: InstagramCapabilityName;
  icon: typeof IconPhoto;
}[] = [
  { name: 'publishing', icon: IconPhoto },
  { name: 'comments', icon: IconMessageCircle },
  { name: 'messages', icon: IconMessages },
];

export function InstagramConnectionCard({
  account,
  hasAgency,
  canManage,
  onChanged,
}: {
  account: InstagramAccount | null;
  hasAgency: boolean;
  canManage: boolean;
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
  const { submit: repair, isLoading: isRepairing } = useRepairInstagram();

  const startConnect = async () => {
    try {
      const { url } = await requestUrl({});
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

  const handleRepair = async () => {
    try {
      await repair({});
      onChanged();
      toast.success(t('checked'));
    } catch (error) {
      toast.error(errorMessage(error, t('checkError')));
    }
  };

  if (!hasAgency) return <AgencyFirstNotice />;

  if (!account || account.status === 'revoked') {
    return (
      <DisconnectedCard
        onConnect={startConnect}
        isLoading={isRedirecting}
        canManage={canManage}
      />
    );
  }

  const capabilityValues = Object.values(account.capabilities);
  const isExpired = account.status === 'expired';
  const needsReconnect =
    isExpired ||
    account.expiringSoon ||
    capabilityValues.some((capability) =>
      ['token_expired', 'grant_unknown', 'permission_missing'].includes(
        capability.reason,
      ),
    );
  const needsRepair =
    !needsReconnect &&
    capabilityValues.some((capability) => capability.status !== 'ready');
  const hasCapabilityIssue = capabilityValues.some(
    (capability) => capability.status !== 'ready',
  );

  return (
    <>
      <section className="rounded-2xl border border-line bg-white p-4 lg:p-5">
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
              <IconBrandInstagram className="size-7" aria-hidden />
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

          {canManage && (
            <div className="flex flex-wrap items-center gap-2">
              {needsReconnect && (
                <Button
                  size="sm"
                  onClick={startConnect}
                  disabled={isRedirecting}
                  className="gap-1.5"
                >
                  <IconPlugConnected className="size-4" aria-hidden />
                  {isRedirecting ? t('redirecting') : t('reconnect')}
                </Button>
              )}
              {needsRepair && (
                <Button
                  size="sm"
                  onClick={handleRepair}
                  disabled={isRepairing}
                  className="gap-1.5"
                >
                  <IconRefresh className="size-4" aria-hidden />
                  {isRepairing ? t('checking') : t('checkConnection')}
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                onClick={() => setConfirmOpen(true)}
                className="gap-1.5 border-line text-slate-600 hover:bg-canvas"
              >
                <IconPlugConnectedX className="size-4" aria-hidden />
                {t('disconnect')}
              </Button>
            </div>
          )}
        </div>

        <div className="mt-5 border-t border-line pt-4">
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
                {t(hasCapabilityIssue ? 'tokenHealthy' : 'healthy')}
              </span>
              {account.expiresInDays !== null && (
                <span>
                  {t('validForDays', {
                    days: format.number(account.expiresInDays),
                  })}
                </span>
              )}
            </div>
          )}
        </div>

        <div className="mt-4 grid gap-2 border-t border-line pt-4">
          {CAPABILITIES.map(({ name, icon: Icon }) => (
            <CapabilityHealth
              key={name}
              name={name}
              capability={account.capabilities[name]}
              icon={<Icon className="size-5" aria-hidden />}
            />
          ))}
        </div>

        {!canManage && hasCapabilityIssue && (
          <div className="mt-3 rounded-xl bg-slate-50 px-3 py-2.5 text-sm text-slate-600">
            {t('askOwner')}
          </div>
        )}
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

function CapabilityHealth({
  name,
  capability,
  icon,
}: {
  name: InstagramCapabilityName;
  capability: InstagramCapability;
  icon: React.ReactNode;
}) {
  const t = useTranslations('dashboard.instagram.card');
  const format = useFormatter();

  return (
    <div className="flex items-start gap-3 rounded-xl bg-slate-50 px-3 py-2.5">
      <span className="mt-0.5 text-slate-400">{icon}</span>
      <div className="min-w-0 grow">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[13px] font-semibold text-slate-900">
            {t(`capabilities.${name}`)}
          </p>
          <span
            className={cn(
              'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1',
              instagramCapabilityTone[capability.status],
            )}
          >
            {t(`capabilityStatus.${capability.status}`)}
          </span>
        </div>
        <p className="mt-1 text-[12px] leading-relaxed text-slate-500">
          {t(`capabilityReason.${capability.reason}`)}
        </p>
        {capability.checkedAt && (
          <p className="mt-1 text-[11px] text-slate-400">
            {t('lastChecked', {
              date: format.dateTime(new Date(capability.checkedAt), {
                dateStyle: 'medium',
                timeStyle: 'short',
              }),
            })}
          </p>
        )}
      </div>
    </div>
  );
}

function DisconnectedCard({
  onConnect,
  isLoading,
  canManage,
}: {
  onConnect: () => void;
  isLoading: boolean;
  canManage: boolean;
}) {
  const t = useTranslations('dashboard.instagram.card');

  return (
    <section className="rounded-2xl border border-line bg-white p-4 lg:p-5">
      <div className="flex items-start gap-4">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-fuchsia-500 to-orange-400 text-white">
          <IconBrandInstagram className="size-7" aria-hidden />
        </span>
        <div className="grow">
          <h2 className="font-bold text-slate-900">{t('connectTitle')}</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">
            {t('connectBody')}
          </p>

          <ul className="mt-4 grid gap-2">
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

          {canManage ? (
            <Button
              onClick={onConnect}
              disabled={isLoading}
              className="mt-5 gap-2"
            >
              <IconBrandInstagram className="size-5" aria-hidden />
              {isLoading ? t('connectRedirecting') : t('connectAction')}
            </Button>
          ) : (
            <div className="mt-4 rounded-xl bg-slate-50 px-3 py-2.5 text-sm text-slate-600">
              {t('askOwnerToConnect')}
            </div>
          )}

          <p className="mt-4 flex items-start gap-2 text-xs leading-5 text-slate-500">
            <IconShieldLock className="mt-0.5 size-4 shrink-0" aria-hidden />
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
    <section className="rounded-2xl border border-dashed border-line bg-white p-6 text-center">
      <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
        <IconBrandInstagram className="size-7" aria-hidden />
      </span>
      <h2 className="mt-4 font-bold text-slate-900">{t('agencyFirstTitle')}</h2>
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
      ? 'bg-red-50 text-red-700 ring-red-100'
      : account.expiringSoon
        ? 'bg-amber-50 text-amber-700 ring-amber-100'
        : 'bg-emerald-50 text-emerald-700 ring-emerald-100';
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
}: {
  tone: 'warning' | 'danger';
  icon: React.ReactNode;
  title: string;
  body: string;
}) {
  return (
    <div
      className={cn(
        'flex items-start gap-3 rounded-xl p-3.5',
        tone === 'danger'
          ? 'bg-red-50 text-red-700'
          : 'bg-amber-50 text-amber-800',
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

function expiryPhrase(
  t: ReturnType<typeof useTranslations<'dashboard.instagram.card'>>,
  format: ReturnType<typeof useFormatter>,
  days: number | null,
): string {
  if (days === null) return t('expirySoon');
  if (days <= 0) return t('expiryToday');
  return t('expiryInDays', { days: format.number(days) });
}
