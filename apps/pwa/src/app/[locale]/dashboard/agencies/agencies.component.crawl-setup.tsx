'use client';

import { Link } from '@/i18n/i18n.navigation';
import { Button, Input } from '@/ui/atoms';
import {
  IconAlertTriangle,
  IconArrowRight,
  IconCalendarClock,
  IconCircleCheck,
  IconListCheck,
  IconWorldWww,
} from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { useSetupWebsiteCrawl, useWebsiteCrawlSetup } from './agencies.api';
import { CRAWL_SETUP_ACTIONABLE, WebsiteCrawlSetup } from './agencies.types';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';

/**
 * Turns an approved address into a running crawl, in the place the address was
 * just approved.
 *
 * This used to be five actions on another screen, starting with retyping the
 * agency's name and URL into a form that had no idea whether either had been
 * reviewed. Here the only input is the recipe, because everything else is a
 * fact the system already holds — and a reviewer who has just read the site is
 * the person who knows what its listing pages look like.
 *
 * It is deliberately below, and separate from, the website decision: approving
 * an address and pointing a crawler at it are two acts, and one button doing
 * both is how the wrong one gets clicked.
 */
export function WebsiteCrawlSetupSection({
  channelId,
  onConfigured,
}: {
  channelId: number;
  /** Refreshes the queue: the row's `linked` chip is about to change. */
  onConfigured: () => void;
}) {
  const t = useTranslations('dashboard.agencies.modal.crawlSetup');
  const errorMessage = useApiErrorMessage();
  const { data, isLoading, refresh } = useWebsiteCrawlSetup(channelId);
  const { submit, isLoading: isSaving } = useSetupWebsiteCrawl(channelId);

  const [recipeJson, setRecipeJson] = useState('');
  const [error, setError] = useState<string | undefined>();

  // Keyed on the channel: opening the modal on a different agency must not
  // carry a half-pasted recipe across, and re-reading the same channel after a
  // successful setup must not wipe what the operator can still see.
  useEffect(() => {
    setRecipeJson('');
    setError(undefined);
  }, [channelId]);

  if (isLoading && !data) {
    return (
      <Shell title={t('title')}>
        <Muted>{t('loading')}</Muted>
      </Shell>
    );
  }
  if (!data) return null;

  // Pending and rejected addresses get no section at all: the decision controls
  // directly above are the whole answer, and a second block restating them
  // would read as a step the operator has failed to complete.
  if (data.state === 'review-pending' || data.state === 'review-rejected') {
    return null;
  }
  if (data.state === 'not-website') return null;

  const submitRecipe = async () => {
    let spec: Record<string, unknown>;
    try {
      spec = JSON.parse(recipeJson) as Record<string, unknown>;
    } catch {
      setError(t('errors.json'));
      return;
    }

    setError(undefined);
    try {
      await submit({ spec });
      // The input is kept on purpose — the server may have accepted only part
      // of the composition, and a retry needs the same text.
      await refresh();
      onConfigured();
    } catch (submitError) {
      setError(errorMessage(submitError, t('errors.setup')));
    }
  };

  return (
    <Shell title={t('title')}>
      {data.state === 'stale-link' && <Blocker>{t('staleLink')}</Blocker>}

      {/* Read from the fact, not from the state: withdrawal after setup leaves
          a configured target the operator still needs to see, so the warning
          has to be able to sit beside the summary rather than replace it. */}
      {!data.crawlConsent && <Blocker>{t('noConsent')}</Blocker>}

      {(data.state === 'configured' || data.state === 'incomplete') && (
        <ConfiguredSummary setup={data} />
      )}

      {CRAWL_SETUP_ACTIONABLE.includes(data.state) && (
        <div className="space-y-3">
          <p className="text-[12px] leading-6 text-slate-600">
            {data.state === 'incomplete' ? t('resumeHint') : t('approvedHint')}
          </p>

          <div className="rounded-xl bg-slate-50 px-3 py-2.5 text-[12px] text-slate-500">
            <span className="text-slate-400">{t('siteLabel')}:</span>{' '}
            <span className="font-medium text-slate-700">
              {data.agencyName}
            </span>{' '}
            <span dir="ltr" className="text-slate-500">
              {data.url.replace(/^https?:\/\//, '')}
            </span>
          </div>

          <Input
            textarea
            rows={8}
            label={t('recipeLabel')}
            value={recipeJson}
            onChange={(event) => setRecipeJson(event.target.value)}
            placeholder={t('recipePlaceholder')}
            dir="ltr"
            className="font-mono text-[12px] ltr:text-left"
            error={error}
            disabled={isSaving}
          />

          <p className="flex items-start gap-2 text-[11px] leading-5 text-slate-400">
            <IconCalendarClock className="mt-0.5 size-3.5 shrink-0" />
            {t('scheduleExpectation')}
          </p>

          <div className="flex justify-end">
            <Button
              onClick={submitRecipe}
              disabled={isSaving || !recipeJson.trim()}
              className="gap-1.5"
            >
              <IconWorldWww className="size-4" />
              {isSaving ? t('saving') : t('action')}
            </Button>
          </div>
        </div>
      )}
    </Shell>
  );
}

/** What now exists, and the one link to where it is operated. */
function ConfiguredSummary({ setup }: { setup: WebsiteCrawlSetup }) {
  const t = useTranslations('dashboard.agencies.modal.crawlSetup');
  const format = useFormatter();

  return (
    <div className="space-y-2.5 rounded-xl bg-emerald-50/60 p-3 ring-1 ring-emerald-100">
      <p className="flex items-center gap-1.5 text-[13px] font-medium text-emerald-700">
        <IconCircleCheck className="size-4 shrink-0" />
        {setup.state === 'configured' ? t('success') : t('incomplete')}
      </p>

      <dl className="grid gap-1.5 text-[12px] text-slate-600 sm:grid-cols-2">
        {setup.target && (
          <Fact label={t('facts.target')}>
            <span dir="ltr">{setup.target.baseUrl}</span>
          </Fact>
        )}
        <Fact label={t('facts.recipe')}>
          {setup.activeRecipe ? (
            <span className="inline-flex items-center gap-1">
              <IconListCheck className="size-3.5 text-slate-400" />
              {t('facts.recipeVersion', {
                version: format.number(setup.activeRecipe.version),
              })}
            </span>
          ) : (
            t('facts.missing')
          )}
        </Fact>
        <Fact label={t('facts.schedule')}>
          {setup.schedule ? (
            <span className="inline-flex items-center gap-1.5">
              {t(setup.schedule.enabled ? 'facts.enabled' : 'facts.paused')}
              {/* A cron expression is a Latin technical token: inside Persian
                  prose the bidi algorithm reorders its step operator to the
                  wrong side, which reads as a different schedule entirely. */}
              <span dir="ltr" className="font-mono text-[11px]">
                {setup.schedule.cron}
              </span>
            </span>
          ) : (
            t('facts.missing')
          )}
        </Fact>
        <Fact label={t('facts.nextRun')}>
          {setup.schedule?.nextRunAt
            ? format.dateTime(new Date(setup.schedule.nextRunAt), 'stamp')
            : t('facts.missing')}
        </Fact>
      </dl>

      <Link
        href="/dashboard/crawler"
        className="inline-flex items-center gap-1 text-[12px] font-medium text-primary-700 hover:underline"
      >
        {t('openCrawler')}
        <IconArrowRight className="size-3.5 rtl:rotate-180" />
      </Link>
    </div>
  );
}

function Fact({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] text-slate-400">{label}</dt>
      <dd className="truncate font-medium text-slate-700">{children}</dd>
    </div>
  );
}

function Shell({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-3 border-t border-line pt-3">
      <h4 className="text-[13px] font-bold text-slate-700">{title}</h4>
      {children}
    </div>
  );
}

function Muted({ children }: { children: React.ReactNode }) {
  return <p className="text-[12px] leading-6 text-slate-400">{children}</p>;
}

/** A fact this screen reports and must not change. */
function Blocker({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-[12px] leading-6 text-amber-700">
      <IconAlertTriangle className="mt-0.5 size-4 shrink-0" />
      {children}
    </p>
  );
}
