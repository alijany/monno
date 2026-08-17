'use client';

import { Button } from '@/ui/atoms';
import { ConfirmModal } from '@/ui/molecules/confirm-modal';
import {
  IconCalendarClock,
  IconListCheck,
  IconLogin2,
  IconPlayerPlay,
  IconRefresh,
  IconTrash,
} from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import {
  useReconcileSession,
  useResetSession,
  useTargetAuth,
} from './crawler.api';
import { OtpLoginModal } from './crawler.component.otp-login-modal';
import { RecipesModal } from './crawler.component.recipes-modal';
import { RunCrawlModal } from './crawler.component.run-modal';
import { ScheduleModal } from './crawler.component.schedule-modal';
import {
  AccessibilityPill,
  AuthStatusPill,
  TargetStatusPill,
} from './crawler.component.status-pill';
import { CrawlTarget, CrawlerAuthStatus } from './crawler.types';

/**
 * One configured website, as a dashboard row rather than a card.
 *
 * Rows because this is a list an operator scans: equal-height cards gave a
 * three-line target the same weight as one that is failing, and reflowed into a
 * column of half-empty boxes on a phone. The action set is unchanged — every
 * run, schedule, recipe, login, and session control that existed still does.
 */
export function TargetRow({
  target,
  onRefresh,
}: {
  target: CrawlTarget;
  onRefresh?: () => void;
}) {
  const t = useTranslations('dashboard.crawler.target');
  const [loginOpen, setLoginOpen] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [runOpen, setRunOpen] = useState(false);
  const [recipesOpen, setRecipesOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [message, setMessage] = useState<string | undefined>();

  const { data: auth, refresh: refreshAuth } = useTargetAuth(target.id);
  const reconcile = useReconcileSession(target.id);
  const reset = useResetSession(target.id);

  const authStatus = auth?.authStatus ?? CrawlerAuthStatus.LOGIN_REQUIRED;
  const needsLogin =
    target.requiresAuth && authStatus !== CrawlerAuthStatus.LOGGED_IN;
  const loggedIn = authStatus === CrawlerAuthStatus.LOGGED_IN;

  const handleReconcile = async () => {
    setMessage(undefined);
    try {
      const res = await reconcile.submit(undefined);
      setMessage(
        res.authStatus === CrawlerAuthStatus.LOGGED_IN
          ? t('session.valid')
          : t('session.expired'),
      );
      refreshAuth();
    } catch {
      setMessage(t('session.checkFailed'));
    }
  };

  const handleReset = async () => {
    setResetOpen(false);
    setMessage(undefined);
    try {
      await reset.submit(undefined);
      setMessage(t('session.reset'));
      refreshAuth();
      onRefresh?.();
    } catch {
      setMessage(t('session.resetFailed'));
    }
  };

  return (
    <div className="flex flex-col gap-3 p-4 lg:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-semibold text-slate-900">{target.name}</p>
          <p
            dir="ltr"
            className="mt-0.5 truncate text-[12px] text-slate-500 ltr:text-left rtl:text-right"
          >
            {target.baseUrl}
            {target.startPath}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <TargetStatusPill status={target.status} />
          <AccessibilityPill status={target.accessibility} />
          {target.requiresAuth && <AuthStatusPill status={authStatus} />}
        </div>
      </div>

      {target.lastError && (
        <p className="rounded-xl bg-red-50 px-3 py-2 text-[12px] leading-6 text-red-700">
          {target.lastError}
        </p>
      )}

      {/* Stable order: the primary action never moves as status chips, error
          text, or translated labels change length. */}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          onClick={() => setRunOpen(true)}
          disabled={needsLogin}
          title={needsLogin ? t('actions.loginFirst') : undefined}
          className="min-h-11 gap-1.5"
        >
          <IconPlayerPlay className="size-4" />
          {t('actions.run')}
        </Button>

        <Button
          variant="outline"
          size="sm"
          onClick={() => setScheduleOpen(true)}
          className="min-h-11 gap-1.5"
        >
          <IconCalendarClock className="size-4" />
          {t('actions.schedule')}
        </Button>

        <Button
          variant="outline"
          size="sm"
          onClick={() => setRecipesOpen(true)}
          className="min-h-11 gap-1.5"
        >
          <IconListCheck className="size-4" />
          {t('actions.recipes')}
        </Button>

        {target.requiresAuth && (
          <Button
            variant={needsLogin ? 'primary' : 'outline'}
            size="sm"
            onClick={() => setLoginOpen(true)}
            className="min-h-11 gap-1.5"
          >
            <IconLogin2 className="size-4" />
            {loggedIn ? t('actions.manageSession') : t('actions.login')}
          </Button>
        )}

        {loggedIn && (
          <Button
            variant="ghost"
            size="sm"
            onClick={handleReconcile}
            disabled={reconcile.isLoading}
            className="min-h-11 gap-1.5"
          >
            <IconRefresh className="size-4" />
            {reconcile.isLoading
              ? t('actions.checkingSession')
              : t('actions.checkSession')}
          </Button>
        )}

        <Button
          variant="ghost"
          size="sm"
          onClick={() => setResetOpen(true)}
          disabled={reset.isLoading}
          className="min-h-11 gap-1.5 text-red-600 hover:text-red-700"
        >
          <IconTrash className="size-4" />
          {reset.isLoading
            ? t('actions.resettingSession')
            : t('actions.resetSession')}
        </Button>
      </div>

      {message && <p className="text-[12px] text-slate-500">{message}</p>}

      <ConfirmModal
        isOpen={resetOpen}
        onClose={() => setResetOpen(false)}
        onConfirm={handleReset}
        title={t('resetConfirm.title')}
        message={t('resetConfirm.message', { name: target.name })}
        confirmButtonText={t('resetConfirm.confirm')}
      />

      <OtpLoginModal
        target={target}
        authStatus={authStatus}
        isOpen={loginOpen}
        onClose={() => setLoginOpen(false)}
        onChanged={() => {
          refreshAuth();
          onRefresh?.();
        }}
      />

      <ScheduleModal
        target={target}
        isOpen={scheduleOpen}
        onClose={() => setScheduleOpen(false)}
        onChanged={() => onRefresh?.()}
      />

      <RunCrawlModal
        target={target}
        isOpen={runOpen}
        onClose={() => setRunOpen(false)}
        onChanged={() => onRefresh?.()}
      />

      <RecipesModal
        target={target}
        isOpen={recipesOpen}
        onClose={() => setRecipesOpen(false)}
      />
    </div>
  );
}
