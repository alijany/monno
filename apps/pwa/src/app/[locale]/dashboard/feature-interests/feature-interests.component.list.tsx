'use client';

import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { isolate } from '@/libs/format/format.bidi';
import { cn } from '@/libs/style/style.util.helpers';
import { Button, Input } from '@/ui/atoms';
import { IconCheck, IconRotateClockwise } from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'react-toastify';
import { agencyStatusTone } from '../agency/agency.types';
import { useUpdateFeatureFollowUp } from './feature-interests.api';
import {
  AdminFeatureInterest,
  FeatureFollowUp,
  followUpTone,
  interestTone,
} from './feature-interests.types';

export function FeatureInterestList({
  items,
  onChanged,
}: {
  items: AdminFeatureInterest[];
  onChanged: () => void;
}) {
  return (
    <div className="divide-y divide-line">
      {items.map((item) => (
        <FeatureInterestRow
          // Remount on any change so the note starts from the saved value.
          key={`${item.id}-${item.changedAt}-${item.followUpChangedAt}`}
          item={item}
          onChanged={onChanged}
        />
      ))}
    </div>
  );
}

const chip =
  'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1';

function FeatureInterestRow({
  item,
  onChanged,
}: {
  item: AdminFeatureInterest;
  onChanged: () => void;
}) {
  const t = useTranslations('dashboard.featureInterests');
  const tStatus = useTranslations('dashboard.agencyStatus');
  const format = useFormatter();
  const errorMessage = useApiErrorMessage();
  const { submit, isLoading } = useUpdateFeatureFollowUp(item.id);
  const [note, setNote] = useState(item.adminNote ?? '');
  const [error, setError] = useState<string | null>(null);
  const date = (value: string) => format.dateTime(new Date(value), 'short');

  const save = async (followUpStatus: FeatureFollowUp, noteOnly = false) => {
    setError(null);
    try {
      await submit({ followUpStatus, adminNote: note.trim() });
      toast.success(noteOnly ? t('noteSaved') : t('updated'));
      onChanged();
    } catch (cause) {
      // The note stays as typed.
      setError(errorMessage(cause, t('updateError')));
    }
  };

  return (
    <article className="p-4 lg:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="min-w-0 font-semibold text-slate-900">
          {item.agency.name}
        </h2>
        <span className={cn(chip, agencyStatusTone[item.agency.status])}>
          {tStatus(`${item.agency.status}.label`)}
        </span>
        <span className={cn(chip, interestTone[item.interest])}>
          {t(`interest.${item.interest}`)}
        </span>
        <span className={cn(chip, followUpTone[item.followUpStatus])}>
          {t(`followUp.${item.followUpStatus}`)}
        </span>
      </div>
      <p className="mt-1 text-[12px] text-slate-500">
        <span className="font-medium text-slate-700">
          {t(`features.${item.feature}`)}
        </span>
        <span aria-hidden> · </span>
        {t('requestedAt', {
          date: date(item.createdAt),
          name: item.createdBy ? isolate(item.createdBy) : t('unknownPerson'),
        })}
        <span aria-hidden> · </span>
        {t('changedAt', {
          date: date(item.changedAt),
          name: item.changedBy ? isolate(item.changedBy) : t('unknownPerson'),
        })}
      </p>

      <dl className="mt-3 grid gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-sm sm:grid-cols-3">
        <Fact label={t('problem')}>{item.problem || t('notReported')}</Fact>
        <Fact label={t('workload')}>{item.workload || t('notReported')}</Fact>
        <Fact label={t('pilot.label')}>{t(`pilot.${item.pilot}`)}</Fact>
      </dl>

      <details className="mt-3 rounded-xl border border-line p-3">
        <summary className="cursor-pointer text-[13px] font-semibold text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
          {item.adminNote ? t('note.summaryWithNote') : t('note.summary')}
        </summary>
        <div className="mt-3">
          <Input
            textarea
            rows={3}
            packageId={`feature-interest-note-${item.id}`}
            dir="auto"
            label={t('note.label')}
            placeholder={t('note.placeholder')}
            value={note}
            maxLength={1000}
            onChange={(event) => setNote(event.target.value)}
            disabled={isLoading}
          />
          <Button
            size="sm"
            variant="outline"
            className="mt-3"
            disabled={isLoading}
            onClick={() => save(item.followUpStatus, true)}
          >
            {isLoading ? t('actions.saving') : t('note.save')}
          </Button>
        </div>
      </details>

      {item.followUpChangedAt && item.followUpChangedBy && (
        <p className="mt-2 text-[11px] text-slate-500">
          {t('audit', {
            date: date(item.followUpChangedAt),
            name: isolate(item.followUpChangedBy),
          })}
        </p>
      )}

      {error && (
        <p className="mt-3 text-sm text-red-600" role="alert">
          {error}
        </p>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        {item.followUpStatus === 'new' && (
          <>
            <Button
              size="sm"
              disabled={isLoading}
              onClick={() => save('contacted')}
              className="gap-1.5"
            >
              <IconCheck className="size-4" stroke={2} aria-hidden />
              {isLoading ? t('actions.saving') : t('actions.contacted')}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={isLoading}
              onClick={() => save('closed')}
            >
              {t('actions.close')}
            </Button>
          </>
        )}
        {item.followUpStatus === 'contacted' && (
          <>
            <Button size="sm" disabled={isLoading} onClick={() => save('closed')}>
              {isLoading ? t('actions.saving') : t('actions.close')}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={isLoading}
              onClick={() => save('new')}
              className="gap-1.5"
            >
              <IconRotateClockwise className="size-4" stroke={1.8} aria-hidden />
              {t('actions.reopen')}
            </Button>
          </>
        )}
        {item.followUpStatus === 'closed' && (
          <Button
            size="sm"
            variant="outline"
            disabled={isLoading}
            onClick={() => save('new')}
            className="gap-1.5"
          >
            <IconRotateClockwise className="size-4" stroke={1.8} aria-hidden />
            {isLoading ? t('actions.saving') : t('actions.reopen')}
          </Button>
        )}
      </div>
    </article>
  );
}

function Fact({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] text-slate-500">{label}</dt>
      <dd dir="auto" className="mt-0.5 whitespace-pre-wrap break-words text-start text-slate-700">
        {children}
      </dd>
    </div>
  );
}
