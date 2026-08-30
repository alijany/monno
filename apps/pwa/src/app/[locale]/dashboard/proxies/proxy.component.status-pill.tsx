'use client';

import { useTranslations } from 'next-intl';

type Tone = { bg: string; text: string; dot: string; ring: string };

// The same five semantic tones the crawler section uses (DESIGN_LANGUAGE.md).
// The dot is reserved for the one live state an operator watches change.
const EMERALD: Tone = {
  bg: 'bg-emerald-50',
  text: 'text-emerald-700',
  dot: 'bg-emerald-500',
  ring: 'ring-emerald-100',
};
const SKY: Tone = {
  bg: 'bg-sky-50',
  text: 'text-sky-700',
  dot: 'bg-sky-500',
  ring: 'ring-sky-100',
};
const SLATE: Tone = {
  bg: 'bg-slate-50',
  text: 'text-slate-600',
  dot: 'bg-slate-400',
  ring: 'ring-slate-200',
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
      className={`inline-flex items-center justify-end gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1 ${tone.bg} ${tone.text} ${tone.ring}`}
    >
      {live && (
        <span className={`size-1.5 rounded-full ${tone.dot}`} aria-hidden="true" />
      )}
      {label}
    </span>
  );
}

/**
 * What the balancer is doing with this upstream — never a health verdict.
 *
 * Three states and no fourth: the sidecar reports which tag it selected, not
 * whether the others are alive, so "in the pool" is the strongest thing that
 * can honestly be said about an enabled upstream nobody is routing through.
 */
export function UpstreamStatePill({
  enabled,
  selected,
}: {
  enabled: boolean;
  selected: boolean;
}) {
  const t = useTranslations('dashboard.proxies.state');

  if (!enabled) return <StatusPill tone={SLATE} label={t('disabled')} />;
  if (selected) return <StatusPill tone={EMERALD} label={t('selected')} live />;
  return <StatusPill tone={SKY} label={t('pooled')} />;
}
