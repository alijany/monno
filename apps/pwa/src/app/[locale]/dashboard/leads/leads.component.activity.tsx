'use client';

import { isolate } from '@/libs/format/format.bidi';
import { useAuth } from '@/components/auth/auth.context.provider';
import {
  IconCalendarEvent,
  IconCalendarOff,
  IconCircleCheck,
  IconEdit,
  IconLock,
  IconLockOpen,
  IconMessageCheck,
  IconPencilCheck,
  IconPlus,
  IconUserCheck,
} from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useLeadTime } from './leads.component.follow-up';
import {
  LeadActivity,
  LeadActivityKind,
  LeadPerson,
} from './leads.types';

const ICONS: Record<LeadActivityKind, typeof IconPlus> = {
  created: IconPlus,
  information_changed: IconEdit,
  response_recorded: IconMessageCheck,
  owner_changed: IconUserCheck,
  next_action_set: IconCalendarEvent,
  next_action_changed: IconCalendarEvent,
  next_action_completed: IconCircleCheck,
  next_action_cleared: IconCalendarOff,
  next_action_cancelled: IconCalendarOff,
  closed: IconLock,
  reopened: IconLockOpen,
  outcome_corrected: IconPencilCheck,
};

/** A person as the timeline names them: "you", or a former member, plainly. */
export function usePersonName() {
  const t = useTranslations('dashboard.leads');
  const { user } = useAuth();

  return (person: LeadPerson) => {
    const name = isolate(person.name);
    return person.userId === user?.id
      ? t('detail.you', { name })
      : person.available
        ? name
        : t('activity.formerMember', { name });
  };
}

/**
 * The lead's durable history, newest first. Every line says who did it and
 * when the server recorded it; a reported response also shows the time the
 * staff member said it happened, labelled as their report.
 */
export function LeadActivityList({ activities }: { activities: LeadActivity[] }) {
  return (
    <ol className="flex flex-col">
      {activities.map((activity, index) => (
        <ActivityItem
          key={activity.id}
          activity={activity}
          isLast={index === activities.length - 1}
        />
      ))}
    </ol>
  );
}

function ActivityItem({
  activity,
  isLast,
}: {
  activity: LeadActivity;
  isLast: boolean;
}) {
  const t = useTranslations('dashboard.leads.activity');
  const format = useFormatter();
  const time = useLeadTime();
  const name = usePersonName();
  const Icon = ICONS[activity.kind];
  const actor = name(activity.actor);
  const outcome = activity.outcomeLabel && isolate(activity.outcomeLabel);

  const describe = (): string => {
    switch (activity.kind) {
      case 'created':
        if (activity.captureMethod === 'traveler_request') {
          return t('createdFromRequest', { actor });
        }
        return activity.sourceLabel
          ? t('createdWithSource', {
              actor,
              source: isolate(activity.sourceLabel),
            })
          : t('created', { actor });
      case 'information_changed':
        return t('changed', {
          actor,
          changes: format.list(
            activity.changes.map((change) =>
              t('change', {
                name:
                  change.field === 'entry'
                    ? `«${isolate(change.label ?? '—')}»`
                    : t(`fields.${change.field}`),
                operation: t(`operation.${change.operation}`),
              }),
            ),
            { type: 'conjunction' },
          ),
        });
      case 'response_recorded':
        return t('responded', { actor });
      case 'owner_changed':
        if (activity.via === 'response' && activity.newOwner) {
          return t('claimed', { owner: name(activity.newOwner) });
        }
        return activity.newOwner
          ? t('assigned', { actor, owner: name(activity.newOwner) })
          : t('cleared', { actor });
      case 'next_action_set':
        return t('nextActionSet', { actor });
      case 'next_action_changed':
        return activity.rescheduled && !activity.textChanged
          ? t('nextActionRescheduled', { actor })
          : t('nextActionChanged', { actor });
      case 'next_action_completed':
        return t('nextActionCompleted', { actor });
      case 'next_action_cleared':
        return t('nextActionCleared', { actor });
      case 'next_action_cancelled':
        return t('nextActionCancelled');
      case 'closed':
        return outcome
          ? t('closedWithOutcome', { actor, outcome })
          : t('closedNoOutcome', { actor });
      case 'reopened':
        return t('reopened', { actor });
      case 'outcome_corrected':
        return outcome
          ? t('outcomeCorrected', { actor, outcome })
          : t('outcomeCorrectedEmpty', { actor });
    }
  };

  // Next-action history keeps the schedule, never the action's text.
  const schedule = activity.actionId
    ? activity.dueAt
      ? time.due(activity.dueAt, activity.allDay)
      : t('unscheduled')
    : null;

  return (
    <li className="relative flex gap-3 pb-4 last:pb-0">
      {!isLast && (
        <span
          className="absolute start-[15px] top-8 bottom-0 w-px bg-line"
          aria-hidden
        />
      )}
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-slate-50 text-slate-500 ring-1 ring-line">
        <Icon className="size-4" aria-hidden />
      </span>
      <div className="min-w-0 pt-1">
        <p className="text-[13px] leading-relaxed text-slate-700">{describe()}</p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[12px] text-slate-500">
          <time dateTime={activity.recordedAt}>
            {time.dateTime(activity.recordedAt)}
          </time>
          {schedule && (
            <>
              <span aria-hidden>·</span>
              <span>{schedule}</span>
            </>
          )}
          {activity.hasNote && (
            <>
              <span aria-hidden>·</span>
              <span>{t('withNote')}</span>
            </>
          )}
          {activity.evidence === 'staff_reported' && (
            <>
              <span aria-hidden>·</span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500">
                {t('staffReported')}
              </span>
            </>
          )}
        </p>
        {activity.occurredAt && (
          <p className="mt-0.5 text-[12px] text-slate-500">
            {t('respondedAt', { time: time.dateTime(activity.occurredAt) })}
          </p>
        )}
      </div>
    </li>
  );
}
