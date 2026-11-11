'use client';

import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { isolate } from '@/libs/format/format.bidi';
import { cn } from '@/libs/style/style.util.helpers';
import { Button, Input } from '@/ui/atoms';
import { IconChevronDown } from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { FormEvent, useState } from 'react';
import { toast } from 'react-toastify';
import { useUpsertFeatureInterest } from './features.api';
import {
  FEATURE_PILOTS,
  FEATURE_PROBLEM_MAX,
  FEATURE_WORKLOAD_MAX,
  FeatureKey,
  FeaturePilot,
  FeatureRequest,
  featureRequestTone,
  UpsertFeatureInterestPayload,
} from './features.types';

interface Draft {
  problem: string;
  workload: string;
  pilot: FeaturePilot;
}

const toDraft = (request: FeatureRequest | null): Draft => ({
  problem: request?.problem ?? '',
  workload: request?.workload ?? '',
  pilot: request?.pilot ?? 'unspecified',
});

/**
 * One future capability and this agency's current answer about it.
 *
 * The primary action only records interest; the problem, workload and pilot
 * questions are optional and stay folded until asked for. Nothing here
 * connects Instagram or turns anything on — a success says only that the
 * request was recorded.
 */
export function FeatureRequestCard({
  feature,
  request,
  canWrite,
  onSaved,
}: {
  feature: FeatureKey;
  request: FeatureRequest | null;
  canWrite: boolean;
  onSaved: () => void;
}) {
  const t = useTranslations('dashboard.futureFeatures');
  const format = useFormatter();
  const errorMessage = useApiErrorMessage();
  const { submit, isLoading } = useUpsertFeatureInterest(feature);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>(() => toDraft(request));
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<'problem' | 'workload', string>>
  >({});
  const [error, setError] = useState<string | null>(null);

  const status = request?.interest ?? 'none';
  const active = status === 'interested';
  const idPrefix = `feature-${feature}`;

  const openDetails = () => {
    // Start from what is saved, so editing never shows a stale draft.
    setDraft(toDraft(request));
    setFieldErrors({});
    setError(null);
    setDetailsOpen(true);
  };

  const save = async (
    payload: UpsertFeatureInterestPayload,
    successKey: 'requested' | 'updated' | 'withdrawn',
  ) => {
    setError(null);
    try {
      await submit(payload);
      toast.success(t(`saved.${successKey}`));
      setDetailsOpen(false);
      onSaved();
    } catch (cause) {
      // The draft stays as typed so nothing is lost on a failed save.
      setError(errorMessage(cause, t('saveError')));
    }
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const problem = draft.problem.trim();
    const workload = draft.workload.trim();
    const errors: typeof fieldErrors = {};
    if (problem.length > FEATURE_PROBLEM_MAX) {
      errors.problem = t('problem.tooLong', { max: FEATURE_PROBLEM_MAX });
    }
    if (workload.length > FEATURE_WORKLOAD_MAX) {
      errors.workload = t('workload.tooLong', { max: FEATURE_WORKLOAD_MAX });
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;

    void save(
      { interest: 'interested', problem, workload, pilot: draft.pilot },
      active ? 'updated' : 'requested',
    );
  };

  const requestOnly = () =>
    // Renewing keeps whatever details are already on record.
    save({ interest: 'interested' }, 'requested');

  return (
    <article className="p-4 lg:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 className="min-w-0 text-[15px] font-semibold text-slate-900">
          {t(`features.${feature}.title`)}
        </h2>
        <span
          className={cn(
            'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1',
            featureRequestTone[status],
          )}
        >
          {t(`status.${status}`)}
        </span>
      </div>
      <p className="mt-1.5 text-sm leading-6 text-slate-600">
        {t(`features.${feature}.body`)}
      </p>

      {request && (
        <p className="mt-2 text-[12px] text-slate-500">
          {t('meta.requested', {
            date: format.dateTime(new Date(request.createdAt), 'short'),
          })}
          <span aria-hidden> · </span>
          {request.changedBy
            ? t('meta.changed', {
                date: format.dateTime(new Date(request.changedAt), 'short'),
                name: isolate(request.changedBy),
              })
            : t('meta.changedNoName', {
                date: format.dateTime(new Date(request.changedAt), 'short'),
              })}
        </p>
      )}

      {request && !detailsOpen && (
        <dl className="mt-3 grid gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-sm sm:grid-cols-3">
          <Fact label={t('facts.problem')}>
            {request.problem || t('notReported')}
          </Fact>
          <Fact label={t('facts.workload')}>
            {request.workload || t('notReported')}
          </Fact>
          <Fact label={t('facts.pilot')}>{t(`pilot.${request.pilot}`)}</Fact>
        </dl>
      )}

      {canWrite && detailsOpen && (
        <form onSubmit={onSubmit} className="mt-4 flex flex-col gap-4" noValidate>
          <div>
            <Input
              textarea
              rows={3}
              // The form appears because this button was pressed, so focus
              // follows it instead of staying on a control that is now gone.
              autoFocus
              packageId={`${idPrefix}-problem`}
              dir="auto"
              label={t('problem.label')}
              placeholder={t('problem.placeholder')}
              value={draft.problem}
              onChange={(event) =>
                setDraft({ ...draft, problem: event.target.value })
              }
              disabled={isLoading}
              aria-invalid={!!fieldErrors.problem}
              aria-describedby={`${idPrefix}-problem-count`}
              error={fieldErrors.problem}
            />
            <Counter
              id={`${idPrefix}-problem-count`}
              value={draft.problem}
              max={FEATURE_PROBLEM_MAX}
            />
          </div>
          <div>
            <Input
              textarea
              rows={2}
              packageId={`${idPrefix}-workload`}
              dir="auto"
              label={t('workload.label')}
              placeholder={t('workload.placeholder')}
              value={draft.workload}
              onChange={(event) =>
                setDraft({ ...draft, workload: event.target.value })
              }
              disabled={isLoading}
              aria-invalid={!!fieldErrors.workload}
              aria-describedby={`${idPrefix}-workload-count`}
              error={fieldErrors.workload}
            />
            <Counter
              id={`${idPrefix}-workload-count`}
              value={draft.workload}
              max={FEATURE_WORKLOAD_MAX}
            />
          </div>
          <fieldset disabled={isLoading}>
            <legend className="mb-2 font-medium text-slate-700">
              {t('pilot.legend')}
            </legend>
            <div className="flex flex-wrap gap-2">
              {FEATURE_PILOTS.map((pilot) => (
                <label
                  key={pilot}
                  className={cn(
                    'flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 text-sm transition-colors duration-200 ease-out has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary',
                    draft.pilot === pilot
                      ? 'border-primary bg-primary-50 text-primary-700'
                      : 'border-line text-slate-700 hover:bg-canvas',
                  )}
                >
                  <input
                    type="radio"
                    name={`${idPrefix}-pilot`}
                    value={pilot}
                    checked={draft.pilot === pilot}
                    onChange={() => setDraft({ ...draft, pilot })}
                    className="accent-primary"
                  />
                  {t(`pilot.${pilot}`)}
                </label>
              ))}
            </div>
          </fieldset>

          {error && (
            <p className="text-sm text-red-600" role="alert">
              {error}
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="sm" disabled={isLoading}>
              {isLoading
                ? t('actions.saving')
                : active
                  ? t('actions.save')
                  : t('actions.requestWithDetails')}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={isLoading}
              onClick={() => {
                setDetailsOpen(false);
                setError(null);
              }}
            >
              {t('actions.cancel')}
            </Button>
          </div>
        </form>
      )}

      {canWrite && !detailsOpen && (
        <>
          {error && (
            <p className="mt-3 text-sm text-red-600" role="alert">
              {error}
            </p>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {active ? (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={isLoading}
                  onClick={openDetails}
                >
                  {t('actions.edit')}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={isLoading}
                  onClick={() =>
                    save({ interest: 'withdrawn' }, 'withdrawn')
                  }
                >
                  {isLoading ? t('actions.saving') : t('actions.withdraw')}
                </Button>
              </>
            ) : (
              <>
                <Button size="sm" disabled={isLoading} onClick={requestOnly}>
                  {isLoading
                    ? t('actions.saving')
                    : status === 'withdrawn'
                      ? t('actions.requestAgain')
                      : t('actions.request')}
                </Button>
                <button
                  type="button"
                  onClick={openDetails}
                  disabled={isLoading}
                  className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-[13px] font-medium text-primary-700 transition-colors duration-200 ease-out hover:bg-primary-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
                >
                  {t('actions.addDetails')}
                  <IconChevronDown className="size-4" aria-hidden />
                </button>
              </>
            )}
          </div>
        </>
      )}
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

function Counter({ id, value, max }: { id: string; value: string; max: number }) {
  const t = useTranslations('dashboard.futureFeatures');
  const format = useFormatter();
  const length = value.trim().length;
  return (
    <p
      id={id}
      className={cn(
        'mt-1 text-end text-[11px]',
        length > max ? 'text-red-600' : 'text-slate-400',
      )}
    >
      {t('count', {
        count: format.number(length),
        max: format.number(max),
      })}
    </p>
  );
}
