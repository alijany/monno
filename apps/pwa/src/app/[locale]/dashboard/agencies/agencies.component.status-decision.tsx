'use client';

import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { Button, Input } from '@/ui/atoms';
import { IconBan, IconCircleCheck } from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'react-toastify';
import { useChangeAgencyStatus } from './agencies.api';
import { DetailPanel } from './agencies.component.parts';
import { AgencyReviewItem } from './agencies.types';

/**
 * The decision about the *business*: activate or suspend, always with a reason.
 * Activation gates public listing (E4-9), so "why is this one active?" must have
 * an answer — the previous decision is shown above the form for that reason.
 *
 * Kept apart from the website decision (E4-10): an operator who meant to accept
 * an address and one who meant to activate an agency must never be one click.
 *
 * Render it keyed on the agency id, so a typed reason never carries across.
 */
export function AgencyStatusDecision({
  agency,
  onUpdated,
}: {
  agency: AgencyReviewItem;
  /** Hands back the row the server returned, so the page isn't stale. */
  onUpdated: (agency: AgencyReviewItem) => void;
}) {
  const t = useTranslations('dashboard.agencies');
  const format = useFormatter();
  const errorMessage = useApiErrorMessage();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | undefined>();
  const { submit, isLoading } = useChangeAgencyStatus(agency.id);

  const decide = async (status: 'active' | 'suspended') => {
    if (reason.trim().length < 3) {
      setError(t('detail.validation.decisionReason'));
      return;
    }

    setError(undefined);
    try {
      const result = await submit({ status, reason: reason.trim() });
      setReason('');
      onUpdated(result.agency);
      toast.success(
        status === 'active'
          ? t('detail.toast.activated')
          : t('detail.toast.suspended'),
      );
    } catch (submitError) {
      setError(errorMessage(submitError, t('detail.errors.decision')));
    }
  };

  const changedAt = agency.statusChangedAt
    ? format.dateTime(new Date(agency.statusChangedAt), 'long')
    : undefined;

  return (
    <DetailPanel
      title={t('detail.sections.agencyStatus')}
      subtitle={t('detail.agencyStatusHint')}
    >
      {/* J2: the previous decision, so "why is this one active?" has an answer. */}
      {changedAt && (
        <div className="space-y-1.5">
          <p className="text-[11px] text-slate-500">
            {agency.statusChangedBy
              ? t('detail.previousDecisionBy', {
                  status: t(`statuses.${agency.status}`),
                  date: changedAt,
                  name: agency.statusChangedBy,
                })
              : t('detail.previousDecision', {
                  status: t(`statuses.${agency.status}`),
                  date: changedAt,
                })}
          </p>
          {agency.statusReason && (
            <p className="rounded-xl bg-slate-50 px-3 py-2 text-[12px] leading-6 text-slate-600">
              {agency.statusReason}
            </p>
          )}
        </div>
      )}

      <Input
        textarea
        rows={3}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        placeholder={t('detail.reasonPlaceholder')}
        aria-label={t('detail.sections.agencyStatus')}
        error={error}
        disabled={isLoading}
      />

      <div className="flex flex-wrap items-center justify-end gap-2">
        {agency.status !== 'suspended' && (
          <Button
            variant="outline"
            onClick={() => decide('suspended')}
            disabled={isLoading}
            className="gap-1.5 border-red-200 text-red-600 hover:bg-red-50"
          >
            <IconBan className="size-4" />
            {t('detail.suspend')}
          </Button>
        )}
        {agency.status !== 'active' && (
          <Button
            onClick={() => decide('active')}
            disabled={isLoading}
            className="gap-1.5"
          >
            <IconCircleCheck className="size-4" />
            {isLoading ? t('detail.saving') : t('detail.activate')}
          </Button>
        )}
      </div>
    </DetailPanel>
  );
}
