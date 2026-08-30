'use client';

import { Button } from '@/ui/atoms';
import {
  IconCalendarClock,
  IconListCheck,
  IconPlayerPlay,
} from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { RecipesModal } from './crawler.component.recipes-modal';
import { RunCrawlModal } from './crawler.component.run-modal';
import { ScheduleModal } from './crawler.component.schedule-modal';
import {
  AccessibilityPill,
  TargetStatusPill,
} from './crawler.component.status-pill';
import { CrawlTarget } from './crawler.types';

/**
 * One configured website, as a dashboard row rather than a card.
 *
 * Rows because this is a list an operator scans: equal-height cards gave a
 * three-line target the same weight as one that is failing, and reflowed into a
 * column of half-empty boxes on a phone. Only provider-independent controls
 * are exposed; browser session controls stay out of this deployment surface.
 */
export function TargetRow({
  target,
  onRefresh,
}: {
  target: CrawlTarget;
  onRefresh?: () => void;
}) {
  const t = useTranslations('dashboard.crawler.target');
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [runOpen, setRunOpen] = useState(false);
  const [recipesOpen, setRecipesOpen] = useState(false);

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

      </div>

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
