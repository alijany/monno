'use client';

import { useTranslations } from 'next-intl';
import { SEARCH_PRIORITIES, SearchPriority } from './locations.types';

const LEVEL_KEYS = {
  2: 'muchHigher',
  1: 'higher',
  0: 'normal',
  [-1]: 'lower',
  [-2]: 'muchLower',
} as const satisfies Record<SearchPriority, string>;

/** The five suggestion-priority levels, highest first. */
export function PrioritySelect({
  value,
  onChange,
  className,
  ...props
}: {
  value: SearchPriority;
  onChange: (value: SearchPriority) => void;
  className: string;
  id?: string;
  disabled?: boolean;
  'aria-label'?: string;
  'aria-describedby'?: string;
}) {
  const t = useTranslations('dashboard.locations.priority');
  return (
    <select
      {...props}
      className={className}
      value={value}
      onChange={(event) => onChange(Number(event.target.value) as SearchPriority)}
    >
      {SEARCH_PRIORITIES.map((level) => (
        <option key={level} value={level}>
          {t(`levels.${LEVEL_KEYS[level]}`)}
        </option>
      ))}
    </select>
  );
}

/** A quiet marker for a place whose priority is not normal; nothing otherwise. */
export function PriorityBadge({ value }: { value: SearchPriority }) {
  const t = useTranslations('dashboard.locations.priority');
  if (!value) return null;
  return (
    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500">
      {t('badge', { level: t(`levels.${LEVEL_KEYS[value]}`) })}
    </span>
  );
}
