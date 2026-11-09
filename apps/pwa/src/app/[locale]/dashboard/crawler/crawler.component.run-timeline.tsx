'use client';

import { cn } from '@/libs/style/style.util.helpers';
import { DataView } from '@/ui/molecules';
import {
  IconBug,
  IconChevronDown,
  IconCircleCheck,
  IconCircleDashed,
} from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { useCrawlRunDetail } from './crawler.api';
import { JobDebugModal } from './crawler.component.job-debug-modal';
import { JobStatusPill } from './crawler.component.status-pill';
import {
  AgencyCrawlRun,
  AgencyCrawlRunDetail,
  CrawlJobStatus,
  TourChangeRow,
} from './crawler.types';
import { TourChangePill } from './crawler.component.status-pill';

/**
 * The agency's runs, newest first, each one expandable into what it actually
 * did.
 *
 * Collapsed rows carry the decision facts — when, how long, what changed, and
 * whether the run saw the whole site. The diagnosis is one interaction deeper
 * because most rows never need it, and putting typed failures in a list of
 * twenty makes the one that matters harder to find, not easier.
 */
export function RunTimeline({
  runs,
  isLoading,
  error,
  onRetry,
}: {
  runs?: AgencyCrawlRun[];
  isLoading: boolean;
  error?: unknown;
  onRetry: () => void;
}) {
  const t = useTranslations('dashboard.crawler.monitor.runs');
  const [expanded, setExpanded] = useState<number>();
  const [debugJobId, setDebugJobId] = useState<number>();

  return (
    <>
      <DataView
        data={runs}
        error={error}
        isLoading={isLoading}
        className="divide-y divide-line overflow-hidden rounded-2xl border border-line"
        isEmpty={(loaded) => !loaded?.length}
        emptyMessage={t('empty')}
        errorTitle={t('dataError.title')}
        errorMessage={t('dataError.message')}
        retryText={t('dataError.retry')}
        onRetry={onRetry}
      >
        {runs?.map((run) => (
          <RunRow
            key={run.id}
            run={run}
            isExpanded={expanded === run.id}
            onToggle={() =>
              setExpanded((current) => (current === run.id ? undefined : run.id))
            }
            onOpenDebug={() => setDebugJobId(run.id)}
          />
        ))}
      </DataView>

      <JobDebugModal
        jobId={debugJobId}
        isOpen={debugJobId != null}
        onClose={() => setDebugJobId(undefined)}
      />
    </>
  );
}

function RunRow({
  run,
  isExpanded,
  onToggle,
  onOpenDebug,
}: {
  run: AgencyCrawlRun;
  isExpanded: boolean;
  onToggle: () => void;
  onOpenDebug: () => void;
}) {
  const t = useTranslations('dashboard.crawler.monitor.runs');
  const format = useFormatter();

  return (
    <div className="bg-white">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isExpanded}
        className="flex min-h-11 w-full flex-wrap items-start justify-between gap-3 p-4 text-start transition-colors duration-200 ease-out hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary lg:p-5"
      >
        <span className="flex min-w-0 grow flex-col gap-1.5">
          <span className="flex flex-wrap items-center gap-2">
            <JobStatusPill status={run.status} />
            {run.failureReason && (
              <span className="text-[12px] font-medium text-red-700">
                {t(`failureReason.${run.failureReason}`)}
              </span>
            )}
            <TraversalMark complete={run.traversalComplete} />
            {run.debugAvailable && (
              <IconBug aria-hidden className="size-3.5 text-slate-400" />
            )}
          </span>
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-slate-500">
            <span>
              {t('started', {
                date: run.startedAt
                  ? format.dateTime(new Date(run.startedAt), 'stamp')
                  : format.dateTime(new Date(run.queuedAt), 'stamp'),
              })}
            </span>
            {run.durationMs != null && (
              <>
                <span aria-hidden>·</span>
                <span>
                  {t('duration', {
                    seconds: format.number(
                      Math.max(1, Math.round(run.durationMs / 1000)),
                      'integer',
                    ),
                  })}
                </span>
              </>
            )}
          </span>
          <Counters run={run} />
        </span>
        <IconChevronDown
          aria-hidden
          className={cn(
            'size-4 shrink-0 text-slate-400 transition-transform duration-200 ease-out',
            isExpanded && 'rotate-180',
          )}
        />
      </button>

      {isExpanded && <RunDetail jobId={run.id} onOpenDebug={onOpenDebug} />}
    </div>
  );
}

/**
 * Every counter the run recorded, always all of them.
 *
 * `candidateRemoved` reads as «یک بار پیدا نشد» rather than "removed" because
 * that is what it means: the tour is missing once and still public, and a
 * second complete read is what decides its fate.
 */
function Counters({ run }: { run: AgencyCrawlRun }) {
  const t = useTranslations('dashboard.crawler.monitor.counters');
  const format = useFormatter();
  const { counters } = run;

  const entries: [string, number][] = [
    ['found', counters.found],
    ['created', counters.created],
    ['updated', counters.updated],
    ['unchanged', counters.unchanged],
    ['rejected', counters.rejected],
    ['candidateRemoved', counters.candidateRemoved],
    ['removed', counters.removed],
    ['reactivated', counters.reactivated],
  ];

  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-slate-600">
      {entries.map(([key, value]) => (
        <span key={key} className={cn(value === 0 && 'text-slate-400')}>
          {t(key as 'found', { value: format.number(value, 'integer') })}
        </span>
      ))}
    </span>
  );
}

/** Whether the run covered the whole site — the fact `completed` cannot carry. */
function TraversalMark({ complete }: { complete?: boolean }) {
  const t = useTranslations('dashboard.crawler.monitor.runs');

  if (complete === true) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
        <IconCircleCheck aria-hidden className="size-3.5" />
        {t('traversalComplete')}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700">
      <IconCircleDashed aria-hidden className="size-3.5" />
      {complete === false ? t('traversalPartial') : t('traversalUnknown')}
    </span>
  );
}

/**
 * The lifecycle, the page counts, and the bounded diagnosis for one run.
 *
 * Exported because the tour-change list opens the very same panel: an operator
 * reading "these four tours were retired" needs the run that decided it, and a
 * second, subtly different rendering of one run would be a second thing to
 * keep true. `showChanges` is off there — the run's changes are the list the
 * disclosure was opened from.
 */
export function RunDetail({
  jobId,
  onOpenDebug,
  showChanges = true,
}: {
  jobId: number;
  onOpenDebug: () => void;
  showChanges?: boolean;
}) {
  const t = useTranslations('dashboard.crawler.monitor.runs');
  const { data, error, isLoading, refresh } = useCrawlRunDetail(jobId);

  return (
    <div className="border-t border-line bg-slate-50/60 p-4 lg:p-5">
      <DataView
        data={data}
        error={error}
        isLoading={isLoading}
        variant="inline"
        className="flex flex-col gap-4"
        errorTitle={t('detailError.title')}
        errorMessage={t('detailError.message')}
        retryText={t('detailError.retry')}
        onRetry={refresh}
      >
        {data && (
          <RunDetailBody
            detail={data}
            onOpenDebug={onOpenDebug}
            showChanges={showChanges}
          />
        )}
      </DataView>
    </div>
  );
}

function RunDetailBody({
  detail,
  onOpenDebug,
  showChanges,
}: {
  detail: AgencyCrawlRunDetail;
  onOpenDebug: () => void;
  showChanges: boolean;
}) {
  const t = useTranslations('dashboard.crawler.monitor.runs');
  const tReason = useTranslations('dashboard.crawler.monitor.incompleteReasons');
  const tFailure = useTranslations('dashboard.crawler.monitor.failureClasses');
  const format = useFormatter();

  return (
    <>
      <Lifecycle detail={detail} />

      {(detail.pagesFetched != null || detail.pagesFailed != null) && (
        <p className="text-[12px] text-slate-600">
          {t('pages', {
            fetched: format.number(detail.pagesFetched ?? 0, 'integer'),
            failed: format.number(detail.pagesFailed ?? 0, 'integer'),
          })}
        </p>
      )}

      {!!detail.incompleteReasons.length && (
        <Section title={t('incompleteTitle')}>
          <ul className="flex flex-col gap-1">
            {detail.incompleteReasons.map((reason) => (
              <li key={reason} className="text-[13px] leading-relaxed text-amber-800">
                {tReason(reason)}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {!!detail.failures.length && (
        <Section title={t('failuresTitle')}>
          <ul className="flex flex-col gap-2">
            {detail.failures.map((failure, index) => (
              <li
                key={`${failure.class}-${failure.field ?? index}`}
                className="rounded-xl border border-line bg-white p-3"
              >
                <p className="text-[13px] font-medium text-slate-800">
                  {tFailure(failure.class)}
                </p>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-slate-500">
                  {failure.field && (
                    <span>{t('failureField', { field: failure.field })}</span>
                  )}
                  {failure.pageType && (
                    <span>{t('failurePage', { pageType: failure.pageType })}</span>
                  )}
                  {failure.count != null && (
                    <span>
                      {t('failureCount', {
                        count: format.number(failure.count, 'integer'),
                      })}
                    </span>
                  )}
                </p>
                {failure.url && (
                  <a
                    href={failure.url}
                    target="_blank"
                    rel="noreferrer"
                    dir="ltr"
                    className="mt-1 block truncate text-[11px] text-primary-700 hover:underline"
                  >
                    {failure.url}
                  </a>
                )}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {!!detail.fieldIssues.length && (
        <Section title={t('fieldsTitle')}>
          <ul className="flex flex-col gap-1">
            {detail.fieldIssues.map((issue) => (
              <li
                key={issue.field}
                className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-slate-600"
              >
                <span className="font-medium text-slate-800">{issue.field}</span>
                <span>
                  {t('fillRate', {
                    rate: format.number(issue.fillRate, 'percent'),
                  })}
                </span>
                {issue.transformFailed > 0 && (
                  <span className="text-amber-700">
                    {t('transformFailed', {
                      count: format.number(issue.transformFailed, 'integer'),
                    })}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {showChanges && <RunChanges detail={detail} />}

      {detail.failureReason ? (
        // The engine wrote this outcome itself: explain it in the operator's
        // language instead of showing its English log line.
        <Section title={t('failureExplainTitle')}>
          <p className="text-[13px] leading-relaxed text-slate-700">
            {t(`failureExplain.${detail.failureReason}`)}
          </p>
        </Section>
      ) : detail.error && (
        <Section title={t('errorTitle')}>
          <p
            dir="ltr"
            className="rounded-xl bg-red-50 px-3 py-2 text-[12px] leading-6 text-red-700 ltr:text-start rtl:text-end"
          >
            {detail.error}
          </p>
        </Section>
      )}

      <NextAction detail={detail} onOpenDebug={onOpenDebug} />
    </>
  );
}

/**
 * Which tours this run actually changed.
 *
 * The two silences are different answers and are never merged. A run older
 * than change recording never said anything about individual tours, and
 * printing "nothing changed" for it would invent a fact. A recorded run with
 * no rows genuinely changed nothing — the counters above still carry what it
 * saw and rejected.
 */
function RunChanges({ detail }: { detail: AgencyCrawlRunDetail }) {
  const t = useTranslations('dashboard.crawler.monitor.changes');

  if (!detail.changesRecorded) {
    return (
      <Section title={t('runTitle')}>
        <p className="text-[13px] leading-relaxed text-slate-500">
          {t('unrecorded')}
        </p>
      </Section>
    );
  }

  if (!detail.changes.length) {
    return (
      <Section title={t('runTitle')}>
        <p className="text-[13px] leading-relaxed text-slate-500">
          {t('none')}
        </p>
      </Section>
    );
  }

  return (
    <Section title={t('runTitle')}>
      <ul className="flex flex-col gap-2">
        {detail.changes.map((change) => (
          <li
            key={change.id}
            className="rounded-xl border border-line bg-white p-3"
          >
            <ChangeIdentity change={change} />
          </li>
        ))}
      </ul>
      {detail.changesTotal > detail.changes.length && (
        <p className="mt-2 text-[12px] text-slate-500">
          {t('shownOf', {
            shown: detail.changes.length,
            total: detail.changesTotal,
          })}
        </p>
      )}
    </Section>
  );
}

/**
 * One change, as every surface prints it: what happened first, then which
 * tour, then where it lives. The URL comes last because it is the longest,
 * least scannable part of the row and the only one that must stay `dir="ltr"`
 * inside a Persian column.
 */
export function ChangeIdentity({ change }: { change: TourChangeRow }) {
  const t = useTranslations('dashboard.crawler.monitor.changes');
  const format = useFormatter();

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="flex flex-wrap items-center gap-2">
        <TourChangePill kind={change.kind} />
        <span className="text-[12px] text-slate-500">
          {format.dateTime(new Date(change.at), 'stamp')}
        </span>
      </span>
      <span className="truncate text-[13px] font-medium text-slate-800">
        {change.tour.title || t('untitled')}
      </span>
      {change.tour.sourceUrl && (
        <a
          href={change.tour.sourceUrl}
          target="_blank"
          rel="noreferrer"
          dir="ltr"
          onClick={(event) => event.stopPropagation()}
          className="block truncate text-[11px] text-primary-700 hover:underline"
        >
          {change.tour.sourceUrl}
        </a>
      )}
    </div>
  );
}

/**
 * Queued → started → finished, as three stamps in one column.
 *
 * `queued` comes from the row's creation time rather than from a state
 * transition, which is why it is labeled as when the run was *asked for*.
 */
function Lifecycle({ detail }: { detail: AgencyCrawlRunDetail }) {
  const t = useTranslations('dashboard.crawler.monitor.runs');
  const format = useFormatter();

  const finishedLabel =
    detail.status === CrawlJobStatus.FAILED
      ? t('lifecycleFailed')
      : detail.status === CrawlJobStatus.CANCELED
        ? t('lifecycleCanceled')
        : t('lifecycleCompleted');

  const steps: [string, string | undefined][] = [
    [t('lifecycleQueued'), detail.queuedAt],
    [t('lifecycleStarted'), detail.startedAt],
    [finishedLabel, detail.finishedAt],
  ];

  return (
    <ol className="flex flex-col gap-1.5 border-s-2 border-line ps-3">
      {steps.map(([label, at]) => (
        <li key={label} className="flex flex-wrap items-baseline gap-x-2 text-[12px]">
          <span className="font-medium text-slate-700">{label}</span>
          <span className="text-slate-500">
            {at ? format.dateTime(new Date(at), 'stamp') : t('lifecyclePending')}
          </span>
        </li>
      ))}
    </ol>
  );
}

/**
 * One next step, never a stack trace and never a promise.
 *
 * Which step depends on what the evidence supports: a stored debug trace can be
 * opened, a field-level failure is a recipe question, and everything else is a
 * re-run — an action this screen names but leaves on the Websites tab, which
 * owns it.
 */
function NextAction({
  detail,
  onOpenDebug,
}: {
  detail: AgencyCrawlRunDetail;
  onOpenDebug: () => void;
}) {
  const t = useTranslations('dashboard.crawler.monitor.runs');

  if (detail.failureReason) {
    return (
      <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-[13px] leading-relaxed text-slate-500">
        {t(`failureAdvice.${detail.failureReason}`)}
      </p>
    );
  }

  if (detail.debugAvailable) {
    return (
      <button
        type="button"
        onClick={onOpenDebug}
        className="inline-flex min-h-11 w-fit items-center gap-1.5 rounded-xl border border-line bg-white px-3 text-[13px] font-medium text-slate-700 transition-colors duration-200 ease-out hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
      >
        <IconBug aria-hidden className="size-4" />
        {t('openDebug')}
      </button>
    );
  }

  const advice = detail.fieldIssues.length || detail.failures.length
    ? t('adviceRecipe')
    : t('adviceRerun');

  return (
    <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-[13px] leading-relaxed text-slate-500">
      {advice}
    </p>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-400">
        {title}
      </h4>
      <div className="mt-1.5">{children}</div>
    </div>
  );
}
