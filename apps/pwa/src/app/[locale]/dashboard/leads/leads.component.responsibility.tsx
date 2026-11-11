'use client';

import { cn } from '@/libs/style/style.util.helpers';
import { useTranslations } from 'next-intl';
import { LeadPerson, RESPONSIBILITY_TONES } from './leads.types';

/** Marks the two responsibility states that need someone to act; nothing otherwise. */
export function ResponsibilityChip({ owner }: { owner: LeadPerson | null }) {
  const t = useTranslations('dashboard.leads.row');
  const state = !owner ? 'unassigned' : !owner.available ? 'unavailable' : null;
  if (!state) return null;

  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium',
        RESPONSIBILITY_TONES[state],
      )}
    >
      {t(state)}
    </span>
  );
}
