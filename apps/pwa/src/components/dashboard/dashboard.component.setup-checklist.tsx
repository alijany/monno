'use client';

import { cn } from '@/libs/style/style.util.helpers';
import { Button } from '@/ui/atoms';
import { IconCircleCheckFilled } from '@tabler/icons-react';
import Link from 'next/link';
import { ReactNode } from 'react';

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
 */
export function SetupChecklist({ steps }: { steps: SetupStep[] }) {
  const doneCount = steps.filter((step) => step.done).length;
  const currentIndex = steps.findIndex((step) => !step.done);
  const allDone = currentIndex === -1;

  return (
    <section className="rounded-3xl border border-slate-200/70 bg-white p-5 shadow-sm lg:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold text-slate-900">
          {allDone ? 'حساب شما آمادهٔ کار است' : 'راه‌اندازی حساب'}
        </h2>
        <span
          className={cn(
            'rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1',
            allDone
              ? 'bg-emerald-50 text-emerald-600 ring-emerald-100'
              : 'bg-slate-50 text-slate-500 ring-slate-100',
          )}
        >
          {allDone
            ? 'تکمیل شد'
            : `${doneCount.toLocaleString('fa-IR')} از ${steps.length.toLocaleString('fa-IR')} گام`}
        </span>
      </div>

      <ol className="mt-5 space-y-3">
        {steps.map((step, index) => {
          const isCurrent = index === currentIndex;

          return (
            <li
              key={step.id}
              className={cn(
                'flex flex-wrap items-start gap-3 rounded-2xl border p-4 transition-colors sm:flex-nowrap',
                isCurrent
                  ? 'border-primary/30 bg-primary/[0.03]'
                  : 'border-slate-100',
              )}
            >
              <StepMarker index={index} done={step.done} current={isCurrent} />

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
                ) : step.href ? (
                  <Link href={step.href}>
                    <Button
                      size="sm"
                      variant={isCurrent ? 'primary' : 'outline'}
                      className={cn(
                        !isCurrent &&
                          'border-slate-200 text-slate-600 hover:bg-slate-50',
                      )}
                    >
                      {step.actionLabel ?? (step.done ? 'ویرایش' : 'شروع')}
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
  index: number;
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
      {(index + 1).toLocaleString('fa-IR')}
    </span>
  );
}
