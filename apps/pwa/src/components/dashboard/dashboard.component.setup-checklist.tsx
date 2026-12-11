'use client';

import { cn } from '@/libs/style/style.util.helpers';
import { Link } from '@/i18n/i18n.navigation';
import { Button } from '@/ui/atoms';
import { IconChevronDown, IconCircleCheckFilled } from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { ReactNode, useState } from 'react';

export interface SetupStep {
  id: string;
  title: string;
  description: string;
  done: boolean;
  href?: string;
  actionLabel?: string;
  /** Replaces the action when a step exists but isn't buildable yet. */
  badge?: string;
  /** A line of live state under the title — the connected handle, a warning. */
  detail?: ReactNode;
  /** An action that is not a link, such as sharing; replaces `href`. */
  action?: ReactNode;
}

/**
 * The activation checklist (Stripe's "activate your account", Shopify's setup
 * guide) — the shell's answer to landing on an empty dashboard.
 *
 * Exactly one step is "current" (the first unfinished one) and it is the only
 * one wearing a primary button, so there is never a question about where to
 * click.
 *
 * Every step here must be completable. A permanently unfinishable checklist
 * reads as a broken promise — work that isn't built yet belongs in the
 * "what's next" card below it, not as a step that can never be ticked.
 *
 * **And a completed one gets out of the way** (E4-11). Setup is scaffolding for
 * the first visit; on the fiftieth it was still the largest block on the screen,
 * holding two ticks that will never change above the work the agency actually
 * came to do. Done collapses it to one line, expandable for anyone who wants to
 * go back and edit — the same move Stripe and Shopify make.
 */
export function SetupChecklist({
  steps,
  title,
  secondaryActions = false,
}: {
  steps: SetupStep[];
  /** Replaces the agency's "Account setup" heading for another workspace's guide. */
  title?: string;
  /**
   * Drops the current step's primary emphasis without changing which step is
   * current. Set once a surface above the checklist owns the page's dominant
   * action — the dashboard's tour overview does (E4-4), and two filled green
   * buttons on one screen is exactly the "where do I click" question the
   * single-primary rule exists to answer.
   */
  secondaryActions?: boolean;
}) {
  const t = useTranslations('dashboard.setup');
  const format = useFormatter();
  const doneCount = steps.filter((step) => step.done).length;
  const currentIndex = steps.findIndex((step) => !step.done);
  const allDone = currentIndex === -1;
  const [expanded, setExpanded] = useState(false);
  const showSteps = !allDone || expanded;

  return (
    <section
      className={cn(
        'rounded-2xl border border-line bg-white',
        allDone ? 'px-5 py-4 lg:px-6' : 'p-5 lg:p-6',
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2
          className={cn(
            'flex items-center gap-2 font-bold',
            allDone ? 'text-sm text-slate-600' : 'text-slate-900',
          )}
        >
          {allDone && (
            <IconCircleCheckFilled className="size-5 shrink-0 text-emerald-600" />
          )}
          {allDone ? t('readyTitle') : (title ?? t('progressTitle'))}
        </h2>

        {allDone ? (
          // The way back in. A button rather than a link: nothing navigates,
          // and the steps it reveals carry their own destinations.
          <button
            type="button"
            onClick={() => setExpanded((value) => !value)}
            aria-expanded={expanded}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-500 transition-colors duration-200 ease-out hover:bg-canvas hover:text-slate-700"
          >
            {expanded ? t('hideSteps') : t('showSteps')}
            <IconChevronDown
              className={cn(
                'size-4 transition-transform',
                expanded && 'rotate-180',
              )}
            />
          </button>
        ) : (
          <span className="rounded-full bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200">
            {t('progress', { done: doneCount, total: steps.length })}
          </span>
        )}
      </div>

      <ol className={cn('space-y-3', showSteps ? 'mt-5' : 'hidden')}>
        {steps.map((step, index) => {
          const isCurrent = index === currentIndex;

          return (
            <li
              key={step.id}
              // Deliberately not `flex-wrap`: wrapping put the marker, the text
              // and the button on three separate lines at 390px, turning a
              // two-step checklist into most of a phone screen.
              className={cn(
                'flex items-start gap-3 rounded-2xl border p-4 transition-colors duration-200 ease-out',
                isCurrent
                  ? 'border-primary-200 bg-primary-50'
                  : 'border-line',
              )}
            >
              <StepMarker
                index={format.number(index + 1)}
                done={step.done}
                current={isCurrent}
              />

              <div className="min-w-0 grow">
                <p
                  className={cn(
                    'font-semibold',
                    step.done ? 'text-slate-500' : 'text-slate-900',
                  )}
                >
                  {step.title}
                </p>
                <p className="mt-0.5 text-sm leading-6 text-slate-500">
                  {step.description}
                </p>
                {step.detail && <div className="mt-2">{step.detail}</div>}
              </div>

              <div className="shrink-0 self-center">
                {step.badge ? (
                  <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-500">
                    {step.badge}
                  </span>
                ) : step.action ? (
                  step.action
                ) : step.href ? (
                  <Link href={step.href}>
                    <Button
                      size="sm"
                      variant={isCurrent && !secondaryActions ? 'primary' : 'outline'}
                    >
                      {step.actionLabel ?? (step.done ? t('edit') : t('start'))}
                    </Button>
                  </Link>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function StepMarker({
  index,
  done,
  current,
}: {
  index: string;
  done: boolean;
  current: boolean;
}) {
  if (done) {
    return (
      <IconCircleCheckFilled className="mt-0.5 size-6 shrink-0 text-emerald-500" />
    );
  }

  return (
    <span
      className={cn(
        'mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ring-1',
        current
          ? 'bg-primary text-primary-ink ring-primary'
          : 'bg-white text-slate-400 ring-slate-200',
      )}
    >
      {index}
    </span>
  );
}
