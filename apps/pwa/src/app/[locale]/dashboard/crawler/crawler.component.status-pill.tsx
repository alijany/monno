'use client';

import { useTranslations } from 'next-intl';
import {
  CrawlJobStatus,
  CrawlTargetStatus,
  CrawlerAuthStatus,
  RecipeStatus,
  TargetAccessibility,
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

export function AuthStatusPill({ status }: { status: CrawlerAuthStatus }) {
  const t = useTranslations('dashboard.crawler.authStatus');
  type Key = Parameters<typeof t>[0];
  const map: Record<CrawlerAuthStatus, [Tone, Key, boolean]> = {
    [CrawlerAuthStatus.LOGGED_IN]: [EMERALD, 'logged_in', false],
    [CrawlerAuthStatus.OTP_PENDING]: [AMBER, 'otp_pending', true],
    [CrawlerAuthStatus.LOGIN_REQUIRED]: [SLATE, 'login_required', false],
    [CrawlerAuthStatus.ERROR]: [RED, 'error', false],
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
