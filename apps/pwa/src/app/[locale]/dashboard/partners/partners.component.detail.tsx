'use client';

import { ManagerEditButton } from '@/components/manager/manager.component.edit';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { cn } from '@/libs/style/style.util.helpers';
import { Button, Input } from '@/ui/atoms';
import {
  IconBan,
  IconCircleCheck,
  IconExternalLink,
  IconInfoCircle,
  IconMail,
  IconPhone,
  IconUser,
} from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { ReactNode, useState } from 'react';
import { toast } from 'react-toastify';
import { storefrontAddress } from '../partner/partner.types';
import { useChangePartnerStatus } from './partners.api';
import {
  NOTE_REQUIRED_DECISIONS,
  PARTNER_DECISIONS,
  PartnerAdminDetail,
  PartnerDecision,
  PartnerReviewItem,
} from './partners.types';

/**
 * Who applied, and how to reach them — with the way to correct their name,
 * phone or email, which edits the person's account.
 */
export function PartnerApplicantPanel({
  partner,
  onOwnerSaved,
}: {
  partner: PartnerReviewItem;
  onOwnerSaved: () => void;
}) {
  const t = useTranslations('partner.admin.detail');
  return (
    <Panel
      title={t('sections.applicant')}
      action={
        <ManagerEditButton
          account={partner.owner}
          endpoint={`/partners/${partner.id}/owner`}
          onSaved={onOwnerSaved}
        />
      }
    >
      <div className="space-y-2.5">
        <Field icon={<IconUser className="size-4" />} label={t('owner.name')}>
          {partner.owner.name || (
            <span className="text-slate-400">{t('owner.noName')}</span>
          )}
        </Field>
        {partner.owner.phone && (
          <Field icon={<IconPhone className="size-4" />} label={t('owner.phone')}>
            <a
              href={`tel:${partner.owner.phone}`}
              dir="ltr"
              className="text-primary-700 hover:underline"
            >
              {partner.owner.phone}
            </a>
          </Field>
        )}
        {partner.owner.email && (
          <Field icon={<IconMail className="size-4" />} label={t('owner.email')}>
            <a
              href={`mailto:${partner.owner.email}`}
              dir="ltr"
              className="break-all text-primary-700 hover:underline"
            >
              {partner.owner.email}
            </a>
          </Field>
        )}
      </div>
    </Panel>
  );
}

/**
 * The storefront and what the partner has done with the approval: tours they
 * promote and bookings attributed to them.
 */
export function PartnerActivityPanel({ detail }: { detail: PartnerAdminDetail }) {
  const t = useTranslations('partner.admin.detail');
  const format = useFormatter();
  const { partner, activity } = detail;
  const { storefront } = activity;
  const live = partner.status === 'approved' && !!storefront?.publishedAt;

  return (
    <Panel
      title={t('sections.activity')}
      subtitle={partner.status !== 'approved' ? t('activity.notApprovedHint') : undefined}
    >
      <div className="space-y-1.5">
        <p className="text-[11px] text-slate-500">{t('sections.storefront')}</p>
        <div className="flex flex-wrap items-center gap-2">
          {live ? (
            <a
              href={`https://${storefrontAddress(partner.slug)}`}
              target="_blank"
              rel="noopener noreferrer"
              dir="ltr"
              className="inline-flex min-w-0 items-center gap-1 text-sm font-semibold text-primary-700 hover:underline"
            >
              <span className="break-all">{storefrontAddress(partner.slug)}</span>
              <IconExternalLink className="size-3.5 shrink-0" aria-hidden />
            </a>
          ) : (
            <bdi dir="ltr" className="break-all text-sm font-semibold text-slate-800">
              {storefrontAddress(partner.slug)}
            </bdi>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-slate-500">
          <span>{t('activity.storefront')}:</span>
          <span className="font-medium text-slate-700">
            {!storefront
              ? t('activity.storefrontNone')
              : storefront.publishedAt
                ? t('activity.storefrontPublished', {
                    date: format.dateTime(new Date(storefront.publishedAt), 'long'),
                  })
                : t('activity.storefrontUnpublished')}
          </span>
          {storefront?.hasUnpublishedChanges && (
            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700 ring-1 ring-amber-100">
              {t('activity.storefrontDraft')}
            </span>
          )}
        </div>
      </div>

      <dl className="grid grid-cols-3 gap-2 border-t border-line pt-3">
        <Count label={t('activity.selectedTours')} value={activity.selectedTours} />
        <Count label={t('activity.ordersTotal')} value={activity.orders.total} />
        <Count label={t('activity.ordersPaid')} value={activity.orders.paid} />
      </dl>
    </Panel>
  );
}

/** What the applicant declared: channels, audience and bio. */
export function PartnerApplicationPanel({
  partner,
}: {
  partner: PartnerReviewItem;
}) {
  const t = useTranslations('partner');
  return (
    <Panel title={t('admin.detail.sections.channels')}>
      <ul className="flex flex-col gap-2">
        {partner.channels.map((channel, index) => (
          <li
            key={`${channel.url}-${index}`}
            className="flex min-w-0 flex-wrap items-center gap-2"
          >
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

      <div className="space-y-1.5 border-t border-line pt-3">
        <h3 className="text-[12px] font-semibold text-slate-700">
          {t('admin.detail.sections.audience')}
        </h3>
        <p dir="auto" className="whitespace-pre-line text-sm leading-6 text-slate-700">
          {partner.audienceDescription}
        </p>
      </div>

      {partner.bio && (
        <div className="space-y-1.5 border-t border-line pt-3">
          <h3 className="text-[12px] font-semibold text-slate-700">
            {t('admin.detail.sections.bio')}
          </h3>
          <p dir="auto" className="whitespace-pre-line text-sm leading-6 text-slate-700">
            {partner.bio}
          </p>
        </div>
      )}
    </Panel>
  );
}

/**
 * The decision: approve, reject, suspend or reinstate, with the note the
 * applicant reads. Render it keyed on the partner and its last decision, so a
 * draft note never carries over to another partner or past a recorded one.
 */
export function PartnerDecisionPanel({
  partner,
  onUpdated,
}: {
  partner: PartnerReviewItem;
  /** Hands back the row the server returned, so the page isn't stale. */
  onUpdated: (partner: PartnerReviewItem) => void;
}) {
  const t = useTranslations('partner');
  const format = useFormatter();
  const errorMessage = useApiErrorMessage();
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [deciding, setDeciding] = useState<PartnerDecision | null>(null);
  const { submit, isLoading } = useChangePartnerStatus(partner.id);

  const decisions = PARTNER_DECISIONS[partner.status];
  // What the last decision *was*. Only the applicant's edit moves a rejection
  // back to pending, so a pending row that carries a decision was rejected;
  // every other status is the decision itself.
  const decidedStatus =
    partner.status === 'pending' ? 'rejected' : partner.status;

  const decide = async (decision: PartnerDecision) => {
    const trimmed = note.trim();
    if (NOTE_REQUIRED_DECISIONS.includes(decision) && trimmed.length < 3) {
      setError(t('admin.detail.validation.noteRequired'));
      return;
    }

    setError(undefined);
    setDeciding(decision);
    try {
      const result = await submit({
        status: decision,
        reviewNote: trimmed || undefined,
      });
      toast.success(
        decision === 'approved'
          ? partner.status === 'suspended'
            ? t('admin.detail.toast.reinstated')
            : t('admin.detail.toast.approved')
          : t(`admin.detail.toast.${decision}`),
      );
      onUpdated(result.partner);
    } catch (submitError) {
      setError(errorMessage(submitError, t('admin.detail.errors.decision')));
    } finally {
      setDeciding(null);
    }
  };

  return (
    <Panel title={t('admin.detail.sections.decision')}>
      {partner.status === 'pending' && (
        <p className="flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-[13px] leading-relaxed text-slate-600">
          <IconInfoCircle
            className="mt-0.5 size-4 shrink-0 text-slate-400"
            aria-hidden
          />
          {t('admin.detail.checkHint')}
        </p>
      )}

      {partner.reviewedAt && (
        <div className="space-y-1.5">
          <p className="text-[12px] text-slate-500">
            {partner.reviewedBy
              ? t.rich('admin.detail.previousDecisionBy', {
                  status: t(`statuses.${decidedStatus}`),
                  date: format.dateTime(new Date(partner.reviewedAt), 'full'),
                  name: partner.reviewedBy,
                  who: (chunks) => <bdi dir="auto">{chunks}</bdi>,
                })
              : t('admin.detail.previousDecision', {
                  status: t(`statuses.${decidedStatus}`),
                  date: format.dateTime(new Date(partner.reviewedAt), 'full'),
                })}
          </p>
          {partner.reviewNote && (
            <p
              dir="auto"
              className="whitespace-pre-line rounded-xl bg-slate-50 px-3 py-2.5 text-sm leading-6 text-slate-600"
            >
              {partner.reviewNote}
            </p>
          )}
        </div>
      )}

      {decisions.length ? (
        <>
          <div>
            <Input
              textarea
              rows={3}
              label={t('admin.detail.noteLabel')}
              packageId="partner-review-note"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder={t('admin.detail.notePlaceholder')}
              error={error}
              disabled={isLoading}
            />
            <p className="mt-1.5 text-xs leading-5 text-slate-500">
              {t('admin.detail.noteHint')}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            {decisions.includes('rejected') && (
              <DecisionButton
                tone="danger"
                busy={deciding === 'rejected'}
                disabled={isLoading}
                onClick={() => decide('rejected')}
                label={t('admin.detail.reject')}
              />
            )}
            {decisions.includes('suspended') && (
              <DecisionButton
                tone="danger"
                busy={deciding === 'suspended'}
                disabled={isLoading}
                onClick={() => decide('suspended')}
                label={t('admin.detail.suspend')}
              />
            )}
            {decisions.includes('approved') && (
              <DecisionButton
                tone="primary"
                busy={deciding === 'approved'}
                disabled={isLoading}
                onClick={() => decide('approved')}
                label={
                  partner.status === 'suspended'
                    ? t('admin.detail.reinstate')
                    : t('admin.detail.approve')
                }
              />
            )}
          </div>
        </>
      ) : (
        <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-sm text-slate-500">
          {t('admin.detail.awaitingApplicant')}
        </p>
      )}
    </Panel>
  );
}

function DecisionButton({
  tone,
  busy,
  disabled,
  onClick,
  label,
}: {
  tone: 'primary' | 'danger';
  busy: boolean;
  disabled: boolean;
  onClick: () => void;
  label: string;
}) {
  const t = useTranslations('partner.admin.detail');
  return (
    <Button
      variant={tone === 'primary' ? 'primary' : 'outline'}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'gap-1.5',
        tone === 'danger' && 'border-red-100 text-red-700 hover:bg-red-50',
      )}
    >
      {tone === 'primary' ? (
        <IconCircleCheck className="size-4" aria-hidden />
      ) : (
        <IconBan className="size-4" aria-hidden />
      )}
      {busy ? t('saving') : label}
    </Button>
  );
}

function Panel({
  title,
  subtitle,
  action,
  children,
}: {
  title: string;
  subtitle?: string;
  /** Rendered at the end of the title row. */
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="space-y-3 rounded-2xl border border-line bg-white p-4 lg:p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[13px] font-bold text-slate-800">{title}</h2>
          {subtitle && (
            <p className="mt-0.5 text-[11px] leading-5 text-slate-500">
              {subtitle}
            </p>
          )}
        </div>
        {action}
      </div>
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
      <span className="shrink-0 text-slate-500">{label}:</span>
      <span className="min-w-0 font-medium text-slate-700">{children}</span>
    </div>
  );
}

function Count({ label, value }: { label: string; value: number }) {
  const format = useFormatter();
  return (
    <div className="rounded-xl bg-slate-50 px-3 py-2.5">
      <dt className="text-[11px] leading-4 text-slate-500">{label}</dt>
      <dd className="mt-1 text-lg font-bold text-slate-800">
        {format.number(value)}
      </dd>
    </div>
  );
}
