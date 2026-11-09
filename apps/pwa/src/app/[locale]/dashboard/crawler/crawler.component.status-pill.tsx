'use client';

import { useFormatter, useTranslations } from 'next-intl';
import {
  AgencyCrawlCoverage,
  AgencyCrawlCoverageState,
  AgencyCrawlHealth,
  AgencyCrawlScheduleState,
  CrawlJobStatus,
  CrawlTargetStatus,
  RecipeStatus,
  TargetAccessibility,
  TourChangeKind,
  TourSourceStatus,
} from './crawler.types';

type Tone = { bg: string; text: string; dot: string };

// The five semantic tones from DESIGN_LANGUAGE.md. `ring` is the chip edge; the
// dot is reserved for live states the operator is watching change.
export const EMERALD: Tone = { bg: 'bg-emerald-50', text: 'text-emerald-700', dot: 'bg-emerald-500' };
export const SKY: Tone = { bg: 'bg-sky-50', text: 'text-sky-700', dot: 'bg-sky-500' };
export const AMBER: Tone = { bg: 'bg-amber-50', text: 'text-amber-700', dot: 'bg-amber-400' };
export const RED: Tone = { bg: 'bg-red-50', text: 'text-red-700', dot: 'bg-red-500' };
export const SLATE: Tone = { bg: 'bg-slate-50', text: 'text-slate-600', dot: 'bg-slate-400' };

const RING: Record<string, string> = {
  'bg-emerald-50': 'ring-emerald-100',
  'bg-sky-50': 'ring-sky-100',
  'bg-amber-50': 'ring-amber-100',
  'bg-red-50': 'ring-red-100',
  'bg-slate-50': 'ring-slate-200',
};

/** Small, reusable status badge. `live` adds the dot for in-flight states. */
export function StatusPill({
  tone,
  label,
  live = false,
}: {
  tone: Tone;
  label: string;
  live?: boolean;
}) {
  return (
    <span
      className={`inline-flex items-center justify-end gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1 ${tone.bg} ${tone.text} ${RING[tone.bg]}`}
    >
      {live && <span className={`size-1.5 rounded-full ${tone.dot}`} aria-hidden="true" />}
      {label}
    </span>
  );
}

export function TargetStatusPill({ status }: { status: CrawlTargetStatus }) {
  const t = useTranslations('dashboard.crawler.targetStatus');
  type Key = Parameters<typeof t>[0];
  const map: Record<CrawlTargetStatus, [Tone, Key, boolean]> = {
    [CrawlTargetStatus.READY]: [EMERALD, 'ready', false],
    [CrawlTargetStatus.RUNNING]: [SKY, 'running', true],
    [CrawlTargetStatus.ERROR]: [RED, 'error', false],
    [CrawlTargetStatus.NOT_CONFIGURED]: [SLATE, 'not_configured', false],
  };
  const entry = map[status];
  if (!entry) return <StatusPill tone={SLATE} label={status} />;
  const [tone, key, live] = entry;
  return <StatusPill tone={tone} label={t(key)} live={live} />;
}

export function AccessibilityPill({ status }: { status: TargetAccessibility }) {
  const t = useTranslations('dashboard.crawler.accessibility');
  type Key = Parameters<typeof t>[0];
  const map: Record<TargetAccessibility, [Tone, Key]> = {
    [TargetAccessibility.ONLINE]: [EMERALD, 'online'],
    [TargetAccessibility.OFFLINE]: [RED, 'offline'],
    [TargetAccessibility.UNKNOWN]: [SLATE, 'unknown'],
  };
  const entry = map[status];
  if (!entry) return <StatusPill tone={SLATE} label={status} />;
  const [tone, key] = entry;
  return <StatusPill tone={tone} label={t(key)} />;
}

export function JobStatusPill({ status }: { status: CrawlJobStatus }) {
  const t = useTranslations('dashboard.crawler.jobStatus');
  type Key = Parameters<typeof t>[0];
  const map: Record<CrawlJobStatus, [Tone, Key, boolean]> = {
    [CrawlJobStatus.COMPLETED]: [EMERALD, 'completed', false],
    [CrawlJobStatus.RUNNING]: [SKY, 'running', true],
    [CrawlJobStatus.QUEUED]: [AMBER, 'queued', true],
    [CrawlJobStatus.PENDING]: [AMBER, 'pending', true],
    [CrawlJobStatus.FAILED]: [RED, 'failed', false],
    [CrawlJobStatus.CANCELED]: [SLATE, 'canceled', false],
  };
  const entry = map[status];
  if (!entry) return <StatusPill tone={SLATE} label={status} />;
  const [tone, key, live] = entry;
  return <StatusPill tone={tone} label={t(key)} live={live} />;
}

export function RecipeStatusPill({ status }: { status: RecipeStatus }) {
  const t = useTranslations('dashboard.crawler.recipeStatus');
  type Key = Parameters<typeof t>[0];
  const map: Record<RecipeStatus, [Tone, Key, boolean]> = {
    [RecipeStatus.DRAFT]: [SLATE, 'draft', false],
    [RecipeStatus.VALIDATING]: [SKY, 'validating', true],
    [RecipeStatus.ACTIVE]: [EMERALD, 'active', false],
    [RecipeStatus.REJECTED]: [RED, 'rejected', false],
    [RecipeStatus.RETIRED]: [SLATE, 'retired', false],
  };
  const entry = map[status];
  if (!entry) return <StatusPill tone={SLATE} label={status} />;
  const [tone, key, live] = entry;
  return <StatusPill tone={tone} label={t(key)} live={live} />;
}

/** Gate outcome of the latest M3 validation run — distinct from lifecycle status. */
export function GateBadge({ gatePassed }: { gatePassed?: boolean }) {
  const t = useTranslations('dashboard.crawler.gate');
  if (gatePassed === true) return <StatusPill tone={EMERALD} label={t('passed')} />;
  if (gatePassed === false) return <StatusPill tone={RED} label={t('failed')} />;
  return <StatusPill tone={SLATE} label={t('unvalidated')} />;
}

/**
 * The operator's crawl verdict for one agency.
 *
 * Amber rather than red for `warning` on purpose: a run that completed but did
 * not cover the whole site needs looking at, and calling it a failure next to
 * a crawl that genuinely could not run costs the operator the difference.
 */
export function CrawlHealthPill({ health }: { health: AgencyCrawlHealth }) {
  const t = useTranslations('dashboard.crawler.monitor.health');
  type Key = Parameters<typeof t>[0];
  const map: Record<AgencyCrawlHealth, [Tone, Key, boolean]> = {
    healthy: [EMERALD, 'healthy', false],
    running: [SKY, 'running', true],
    warning: [AMBER, 'warning', false],
    failed: [RED, 'failed', false],
    never_run: [SLATE, 'never_run', false],
  };
  const entry = map[health];
  if (!entry) return <StatusPill tone={SLATE} label={health} />;
  const [tone, key, live] = entry;
  return <StatusPill tone={tone} label={t(key)} live={live} />;
}

/**
 * Source coverage freshness, beside — never instead of — the health verdict.
 * Only the states that need reading are shown: a current source adds no chip.
 */
export function CrawlCoveragePill({
  state,
}: {
  state: AgencyCrawlCoverageState;
}) {
  const t = useTranslations('dashboard.crawler.monitor.coverage');
  if (state === 'overdue') return <StatusPill tone={AMBER} label={t('overdue')} />;
  if (state === 'unknown') return <StatusPill tone={SLATE} label={t('unknown')} />;
  return null;
}

/**
 * When the source was last read completely, and by when it must be again —
 * actual timestamps, with "never read completely" kept apart from any date.
 * Rendered as items of the caller's fact line.
 */
export function CoverageFacts({ coverage }: { coverage: AgencyCrawlCoverage }) {
  const t = useTranslations('dashboard.crawler.monitor.row');
  const format = useFormatter();
  const stamp = (value: string) => format.dateTime(new Date(value), 'stamp');

  return (
    <>
      <span aria-hidden>·</span>
      <span>
        {coverage.lastCompleteRefreshAt
          ? t('lastCompleteRefresh', { date: stamp(coverage.lastCompleteRefreshAt) })
          : t('neverVerified')}
      </span>
      {coverage.dueAt && (
        <>
          <span aria-hidden>·</span>
          <span className={coverage.state === 'overdue' ? 'font-medium text-amber-800' : undefined}>
            {coverage.state === 'overdue'
              ? t('overdueSince', { date: stamp(coverage.dueAt) })
              : t('refreshDue', { date: stamp(coverage.dueAt) })}
          </span>
        </>
      )}
    </>
  );
}

/** Whether the crawl repeats — deliberately never a health signal. */
export function CrawlSchedulePill({
  state,
}: {
  state: AgencyCrawlScheduleState;
}) {
  const t = useTranslations('dashboard.crawler.monitor.schedule');
  type Key = Parameters<typeof t>[0];
  const map: Record<AgencyCrawlScheduleState, [Tone, Key]> = {
    scheduled: [SKY, 'scheduled'],
    paused: [SLATE, 'paused'],
    unscheduled: [AMBER, 'unscheduled'],
  };
  const entry = map[state];
  if (!entry) return <StatusPill tone={SLATE} label={state} />;
  const [tone, key] = entry;
  return <StatusPill tone={tone} label={t(key)} />;
}

/**
 * What one run did to one tour.
 *
 * `missing_once` is amber and `removed` is red because they are different
 * decisions with different consequences: the first tour is still on the public
 * site awaiting a second complete read, and only the second is gone from the
 * listing. Collapsing them into one colour would cost the operator exactly the
 * distinction this history exists to show.
 */
export function TourChangePill({ kind }: { kind: TourChangeKind }) {
  const t = useTranslations('dashboard.crawler.monitor.changeKinds');
  type Key = Parameters<typeof t>[0];
  const map: Record<TourChangeKind, [Tone, Key]> = {
    created: [SKY, 'created'],
    updated: [SLATE, 'updated'],
    reactivated: [EMERALD, 'reactivated'],
    missing_once: [AMBER, 'missing_once'],
    removed: [RED, 'removed'],
  };
  const entry = map[kind];
  if (!entry) return <StatusPill tone={SLATE} label={kind} />;
  const [tone, key] = entry;
  return <StatusPill tone={tone} label={t(key)} />;
}

/**
 * Where the tour stands *now* — a current fact, never a historical event.
 * Uses the same three words the agency's own inventory already uses, so one
 * tour does not have two vocabularies across two screens.
 */
export function TourPresencePill({ status }: { status: TourSourceStatus }) {
  const t = useTranslations('dashboard.crawler.monitor.tourPresence');
  type Key = Parameters<typeof t>[0];
  const map: Record<TourSourceStatus, [Tone, Key]> = {
    active: [EMERALD, 'active'],
    candidate_removed: [AMBER, 'candidate_removed'],
    removed: [RED, 'removed'],
  };
  const entry = map[status];
  if (!entry) return <StatusPill tone={SLATE} label={status} />;
  const [tone, key] = entry;
  return <StatusPill tone={tone} label={t(key)} />;
}
