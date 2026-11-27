'use client';

import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { cn } from '@/libs/style/style.util.helpers';
import { Button, Input } from '@/ui/atoms';
import { Modal } from '@/ui/atoms/ui.modal';
import {
  IconBan,
  IconCircleCheck,
  IconExternalLink,
  IconInfoCircle,
  IconMail,
  IconPhone,
  IconUser,
  IconX,
} from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { ReactNode, useState } from 'react';
import { toast } from 'react-toastify';
import { partnerStatusMeta, storefrontAddress } from '../partner/partner.types';
import { useChangePartnerStatus } from './partners.api';
import {
  NOTE_REQUIRED_DECISIONS,
  PARTNER_DECISIONS,
  PartnerDecision,
  PartnerReviewItem,
} from './partners.types';

/**
 * Everything needed to decide on one partner, in the order the question is
 * answered: who they are → what they declared → what was decided before →
 * what to decide now. The note field sits beside the decision because the
 * applicant reads it. The page keys this component by partner id, so a draft
 * note never carries over to the next row.
 */
export function PartnerReviewModal({
  partner,
  onClose,
  onChanged,
}: {
  partner: PartnerReviewItem | null;
  onClose: () => void;
  onChanged: () => void;
}) {
  const t = useTranslations('partner');
  const errorMessage = useApiErrorMessage();
  const format = useFormatter();
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [deciding, setDeciding] = useState<PartnerDecision | null>(null);
  const { submit, isLoading } = useChangePartnerStatus(partner?.id ?? 0);

  if (!partner) return null;

  const decisions = PARTNER_DECISIONS[partner.status];
  // What the last decision *was*. Only the applicant's edit moves a rejection
  // back to pending, so a pending row that carries a decision was rejected;
  // every other status is the decision itself.
  const decidedStatus =
    partner.status === 'pending' ? 'rejected' : partner.status;

  const decide = async (decision: PartnerDecision) => {
    const trimmed = note.trim();
    if (NOTE_REQUIRED_DECISIONS.includes(decision) && trimmed.length < 3) {
      setError(t('admin.modal.validation.noteRequired'));
      return;
    }

    setError(undefined);
    setDeciding(decision);
    try {
      await submit({ status: decision, reviewNote: trimmed || undefined });
      onChanged();
      onClose();
      toast.success(
        decision === 'approved'
          ? partner.status === 'suspended'
            ? t('admin.modal.toast.reinstated')
            : t('admin.modal.toast.approved')
          : t(`admin.modal.toast.${decision}`),
      );
    } catch (submitError) {
      setError(errorMessage(submitError, t('admin.modal.errors.decision')));
    } finally {
      setDeciding(null);
    }
  };

  return (
    <Modal
      isOpen={!!partner}
      onClose={onClose}
      className="flex flex-col lg:min-w-[640px]"
    >
      <div className="flex items-start justify-between gap-3 border-b border-line p-4 lg:p-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 dir="auto" className="text-lg font-bold text-slate-900">
              {partner.displayName}
            </h2>
            <span
              className={cn(
                'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1',
                partnerStatusMeta[partner.status].tone,
              )}
            >
              {t(`statuses.${partner.status}`)}
            </span>
          </div>
          <p className="mt-1 text-[12px] text-slate-500">
            {t('admin.modal.appliedAt', {
              date: format.dateTime(new Date(partner.appliedAt), 'full'),
            })}
          </p>
        </div>
        <Button
          variant="ghost"
          onClick={onClose}
          aria-label={t('admin.modal.closeLabel')}
          className="size-11 shrink-0 !p-0"
        >
          <IconX className="size-5" aria-hidden />
        </Button>
      </div>

      <div className="flex min-h-0 flex-col gap-5 overflow-auto p-4 lg:p-5">
        {partner.status === 'pending' && (
          <p className="flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-[13px] leading-relaxed text-slate-600">
            <IconInfoCircle className="mt-0.5 size-4 shrink-0 text-slate-400" aria-hidden />
            {t('admin.modal.checkHint')}
          </p>
        )}

        <Section title={t('admin.modal.sections.applicant')}>
          <Field icon={<IconUser className="size-4" />} label={t('admin.modal.owner.name')}>
            {partner.owner.name || (
              <span className="text-slate-400">{t('admin.modal.owner.noName')}</span>
            )}
          </Field>
          {partner.owner.phone && (
            <Field icon={<IconPhone className="size-4" />} label={t('admin.modal.owner.phone')}>
              <a href={`tel:${partner.owner.phone}`} dir="ltr" className="text-primary-700 hover:underline">
                {partner.owner.phone}
              </a>
            </Field>
          )}
          {partner.owner.email && (
            <Field icon={<IconMail className="size-4" />} label={t('admin.modal.owner.email')}>
              <a href={`mailto:${partner.owner.email}`} dir="ltr" className="break-all text-primary-700 hover:underline">
                {partner.owner.email}
              </a>
            </Field>
          )}
        </Section>

        <Section title={t('admin.modal.sections.storefront')}>
          <bdi dir="ltr" className="break-all text-sm font-semibold text-slate-800">
            {storefrontAddress(partner.slug)}
          </bdi>
        </Section>

        <Section title={t('admin.modal.sections.channels')}>
          <ul className="flex flex-col gap-2">
            {partner.channels.map((channel, index) => (
              <li key={`${channel.url}-${index}`} className="flex min-w-0 flex-wrap items-center gap-2">
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">
                  {t(`channelTypes.${channel.type}`)}
                </span>
                <a
                  href={channel.url}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  dir="ltr"
                  className="inline-flex min-w-0 items-center gap-1 text-sm font-medium text-primary-700 hover:underline"
                >
                  <span className="break-all">{channel.url}</span>
                  <IconExternalLink className="size-3.5 shrink-0" aria-hidden />
                </a>
              </li>
            ))}
          </ul>
        </Section>

        <Section title={t('admin.modal.sections.audience')}>
          <p dir="auto" className="whitespace-pre-line text-sm leading-6 text-slate-700">
            {partner.audienceDescription}
          </p>
        </Section>

        {partner.bio && (
          <Section title={t('admin.modal.sections.bio')}>
            <p dir="auto" className="whitespace-pre-line text-sm leading-6 text-slate-700">
              {partner.bio}
            </p>
          </Section>
        )}

        {partner.reviewedAt && (
          <Section title={t('admin.modal.sections.previousDecision')}>
            <p className="text-[13px] text-slate-600">
              {partner.reviewedBy
                ? t.rich('admin.modal.previousDecisionBy', {
                    status: t(`statuses.${decidedStatus}`),
                    date: format.dateTime(new Date(partner.reviewedAt), 'full'),
                    name: partner.reviewedBy,
                    who: (chunks) => <bdi dir="auto">{chunks}</bdi>,
                  })
                : t('admin.modal.previousDecision', {
                    status: t(`statuses.${decidedStatus}`),
                    date: format.dateTime(new Date(partner.reviewedAt), 'full'),
                  })}
            </p>
            {partner.reviewNote && (
              <p dir="auto" className="whitespace-pre-line rounded-xl bg-slate-50 px-3 py-2.5 text-sm leading-6 text-slate-600">
                {partner.reviewNote}
              </p>
            )}
          </Section>
        )}

        <Section title={t('admin.modal.sections.decision')}>
          {decisions.length ? (
            <div>
              <Input
                textarea
                rows={3}
                label={t('admin.modal.noteLabel')}
                packageId="partner-review-note"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder={t('admin.modal.notePlaceholder')}
                error={error}
                disabled={isLoading}
              />
              <p className="mt-1.5 text-xs leading-5 text-slate-500">
                {t('admin.modal.noteHint')}
              </p>
            </div>
          ) : (
            <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-sm text-slate-500">
              {t('admin.modal.awaitingApplicant')}
            </p>
          )}
        </Section>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-line p-4 lg:p-5">
        {decisions.includes('approved') && (
          <Button onClick={() => decide('approved')} disabled={isLoading} className="gap-1.5">
            <IconCircleCheck className="size-4" aria-hidden />
            {deciding === 'approved'
              ? t('admin.modal.saving')
              : partner.status === 'suspended'
                ? t('admin.modal.reinstate')
                : t('admin.modal.approve')}
          </Button>
        )}
        {decisions.includes('rejected') && (
          <Button
            variant="outline"
            onClick={() => decide('rejected')}
            disabled={isLoading}
            className="gap-1.5 border-red-100 text-red-700 hover:bg-red-50"
          >
            <IconBan className="size-4" aria-hidden />
            {deciding === 'rejected' ? t('admin.modal.saving') : t('admin.modal.reject')}
          </Button>
        )}
        {decisions.includes('suspended') && (
          <Button
            variant="outline"
            onClick={() => decide('suspended')}
            disabled={isLoading}
            className="gap-1.5 border-red-100 text-red-700 hover:bg-red-50"
          >
            <IconBan className="size-4" aria-hidden />
            {deciding === 'suspended' ? t('admin.modal.saving') : t('admin.modal.suspend')}
          </Button>
        )}
        <Button variant="outline" onClick={onClose} disabled={isLoading} className="ms-auto">
          {t('admin.modal.close')}
        </Button>
      </div>
    </Modal>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">
        {title}
      </h3>
      {children}
    </section>
  );
}

function Field({
  icon,
  label,
  children,
}: {
  icon: ReactNode;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-0 items-center gap-2 text-sm">
      <span className="text-slate-400" aria-hidden>
        {icon}
      </span>
      <span className="text-slate-500">{label}:</span>
      <span className="min-w-0 font-medium text-slate-700">{children}</span>
    </div>
  );
}
