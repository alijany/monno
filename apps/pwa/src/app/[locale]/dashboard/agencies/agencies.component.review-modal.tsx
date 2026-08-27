'use client';

import { cn } from '@/libs/style/style.util.helpers';
import { Button, Input, RadioChoose } from '@/ui/atoms';
import { Modal } from '@/ui/atoms/ui.modal';
import {
  IconAlertTriangle,
  IconBan,
  IconBrandInstagram,
  IconCertificate,
  IconCircleCheck,
  IconExternalLink,
  IconPhone,
  IconWorldWww,
  IconX,
} from '@tabler/icons-react';
import { ReactNode, useEffect, useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { toast } from 'react-toastify';
import { useChangeAgencyStatus, useReviewWebsite } from './agencies.api';
import { WebsiteCrawlSetupSection } from './agencies.component.crawl-setup';
import {
  AgencyReviewItem,
  ChannelContentLanguage,
  reviewStatusMeta,
  TIER0_ITEMS,
  Tier0Result,
  websiteReviewMeta,
} from './agencies.types';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';

const EMPTY_TIER0: Tier0Result = {
  publicHtml: false,
  stableUrls: false,
  discoverableListing: false,
  priceInText: false,
  politeCrawling: false,
};

/**
 * Everything needed to decide, plus the two decisions themselves. Ordered the
 * way the question is actually answered: who are they → what did they give us →
 * what did we decide last time → what do we decide now.
 *
 * The two decisions are deliberately not one form (E4-10). Activation judges
 * the agency and gates public listing; the website decision judges an address
 * and gates extraction. They are recorded separately, each with its own
 * evidence and its own footer, because an operator who wanted to accept a site
 * and an operator who wanted to activate a business must never be the same
 * click.
 */
export function AgencyReviewModal({
  agency,
  onClose,
  onChanged,
  onUpdated,
}: {
  agency: AgencyReviewItem | null;
  onClose: () => void;
  onChanged: () => void;
  /** Hands back the row the server returned, so the open modal isn't stale. */
  onUpdated: (agency: AgencyReviewItem) => void;
}) {
  const t = useTranslations('dashboard.agencies');
  const errorMessage = useApiErrorMessage();
  const format = useFormatter();
  const [reason, setReason] = useState('');
  const [tier0, setTier0] = useState<Tier0Result>(EMPTY_TIER0);
  const [contentLanguage, setContentLanguage] =
    useState<ChannelContentLanguage>('fa');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [websiteError, setWebsiteError] = useState<string | undefined>();
  const { submit, isLoading } = useChangeAgencyStatus(agency?.id ?? 0);
  const { submit: submitReview, isLoading: isReviewing } = useReviewWebsite(
    agency?.website?.id ?? 0,
  );

  // Keyed on the id, not the object: a website decision replaces the row with
  // the server's copy, and re-running this on that would wipe an activation
  // reason the operator had already typed.
  const agencyId = agency?.id;
  useEffect(() => {
    setReason('');
    setNote('');
    setError(undefined);
    setWebsiteError(undefined);
    setTier0(agency?.website?.review?.tier0 ?? EMPTY_TIER0);
    setContentLanguage(agency?.website?.contentLanguage ?? 'fa');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agencyId]);

  if (!agency) return null;

  const decide = async (status: 'active' | 'suspended') => {
    if (reason.trim().length < 3) {
      setError(t('modal.validation.decisionReason'));
      return;
    }

    setError(undefined);
    try {
      await submit({ status, reason: reason.trim() });
      onChanged();
      onClose();
      toast.success(
        status === 'active'
          ? t('modal.toast.activated')
          : t('modal.toast.suspended'),
      );
    } catch (submitError) {
      setError(errorMessage(submitError, t('modal.errors.decision')));
    }
  };

  /**
   * Stays open afterwards: the row may have just left the queue behind the
   * modal, and the operator's next move is often the activation below it.
   */
  const decideWebsite = async (decision: 'approved' | 'rejected') => {
    if (decision === 'rejected' && note.trim().length < 3) {
      setWebsiteError(
        t('modal.validation.websiteReason'),
      );
      return;
    }

    setWebsiteError(undefined);
    try {
      const result = await submitReview({
        decision,
        // Approval asserts the operator looked at the five checks, so it always
        // carries them. A rejection carries them only if any were ticked —
        // otherwise the note is the whole evidence, and sending an all-false
        // checklist would claim five findings nobody actually made.
        tier0:
          decision === 'approved' || Object.values(tier0).some(Boolean)
            ? tier0
            : undefined,
        note: note.trim() || undefined,
        // Sent with either decision: what a site publishes in is a fact about
        // the address, not a consequence of accepting it.
        contentLanguage,
      });
      onUpdated(result.agency);
      onChanged();
      toast.success(
        decision === 'approved'
          ? t('modal.toast.websiteApproved')
          : t('modal.toast.websiteRejected'),
      );
    } catch (submitError) {
      setWebsiteError(
        errorMessage(submitError, t('modal.errors.websiteDecision')),
      );
    }
  };

  const canActivate = agency.status !== 'active';
  const canSuspend = agency.status !== 'suspended';
  const busy = isLoading || isReviewing;

  return (
    <Modal
      isOpen={!!agency}
      onClose={onClose}
      className="flex flex-col overflow-hidden bg-white lg:min-w-[640px]"
    >
      <div className="flex max-h-[85vh] flex-col gap-5 overflow-auto p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-slate-800">
                {agency.name}
              </h2>
              <span
                className={cn(
                  'rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1',
                  reviewStatusMeta[agency.status].tone,
                )}
              >
                {t(`statuses.${agency.status}`)}
              </span>
            </div>
            <p className="mt-1 text-[12px] text-slate-400">
              {t('modal.activationHint')}
            </p>
          </div>
          <Button variant="outline" className="!px-2" onClick={onClose}>
            <IconX className="size-4" />
          </Button>
        </div>

        <Section title={t('modal.sections.details')}>
          <Field
            icon={<IconPhone className="size-4" />}
            label={t('modal.phone')}
            value={agency.phone}
            dir="ltr"
          />
          <Field
            icon={<IconCertificate className="size-4" />}
            label={t('modal.license')}
            value={agency.licenseNumber}
          />
          {agency.notes && (
            <p className="rounded-xl bg-slate-50 px-3 py-2 text-[12px] leading-6 text-slate-500">
              {t('modal.internalNote', { note: agency.notes })}
            </p>
          )}
        </Section>

        <Section title={t('modal.sections.website')}>
          {agency.website ? (
            <div className="space-y-3 rounded-2xl border border-slate-100 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={agency.website.url}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  dir="ltr"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-primary-700 hover:underline"
                >
                  <IconWorldWww className="size-4" />
                  {agency.website.url.replace(/^https?:\/\//, '')}
                  <IconExternalLink className="size-3.5" />
                </a>
                <span
                  className={cn(
                    'rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1',
                    websiteReviewMeta[agency.website.reviewStatus].tone,
                  )}
                >
                  {t(`websiteStatuses.${agency.website.reviewStatus}`)}
                </span>
                <StateChip
                  on={agency.website.crawlConsent}
                  onLabel={t('modal.website.consentRecorded')}
                  offLabel={t('modal.website.noConsent')}
                />
                {agency.website.linked && (
                  <StateChip
                    on
                    onLabel={t('modal.website.linked')}
                    offLabel=""
                  />
                )}
              </div>

              {!agency.website.crawlConsent && (
                <p className="text-[12px] leading-6 text-amber-700">
                  {t('modal.website.noConsentHint')}
                </p>
              )}

              {/* The last decision on *this* address — cleared whenever the
                  agency points us at a different one. */}
              {agency.website.reviewedAt && (
                <div className="space-y-1.5">
                  <p className="text-[11px] text-slate-400">
                    {agency.website.reviewedBy
                      ? t('modal.website.lastDecisionBy', {
                          date: format.dateTime(
                            new Date(agency.website.reviewedAt),
                            'long',
                          ),
                          name: agency.website.reviewedBy,
                        })
                      : t('modal.website.lastDecisionUnknown', {
                          date: format.dateTime(
                            new Date(agency.website.reviewedAt),
                            'long',
                          ),
                        })}
                  </p>
                  {agency.website.reviewNote && (
                    <p className="rounded-xl bg-slate-50 px-3 py-2 text-[12px] leading-6 text-slate-600">
                      {agency.website.reviewNote}
                    </p>
                  )}
                </div>
              )}

              <div className="space-y-2 border-t border-slate-100 pt-3">
                <p className="text-[11px] leading-5 text-slate-400">
                  {t('modal.website.checkIntro')}
                </p>
                {TIER0_ITEMS.map((item) => (
                  <Tier0Row
                    key={item.key}
                    label={t(`modal.tier0.${item.key}.label`)}
                    hint={t(`modal.tier0.${item.key}.hint`)}
                    checked={tier0[item.key]}
                    disabled={busy}
                    onToggle={(next) =>
                      setTier0((prev) => ({ ...prev, [item.key]: next }))
                    }
                  />
                ))}
                {/* Check #1 in the standard, answered by data rather than re-asserted. */}
                <p className="flex items-start gap-2 pt-1 text-[11px] leading-5 text-slate-400">
                  <IconCircleCheck className="mt-0.5 size-3.5 shrink-0" />
                  {t('modal.website.consentCheckHint')}
                </p>
              </div>

              {/* Not a Tier-0 check — nothing here passes or fails. It is an
                  observation the operator is already making while reading the
                  site, and the public listing has no other way to learn it. */}
              <div className="space-y-2 border-t border-slate-100 pt-3">
                <p className="text-[13px] font-medium text-slate-700">
                  {t('modal.website.contentLanguageLabel')}
                </p>
                <p className="text-[11px] leading-5 text-slate-400">
                  {t('modal.website.contentLanguageHint')}
                </p>
                <RadioChoose
                  value={contentLanguage}
                  onChange={(value) =>
                    setContentLanguage(value as ChannelContentLanguage)
                  }
                  disabled={busy}
                  options={[
                    {
                      value: 'fa',
                      label: t('modal.website.contentLanguageOptions.fa'),
                    },
                    {
                      value: 'en',
                      label: t('modal.website.contentLanguageOptions.en'),
                    },
                  ]}
                />
              </div>

              <Input
                textarea
                rows={2}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder={t('modal.website.notePlaceholder')}
                error={websiteError}
                disabled={busy}
              />

              <div className="flex flex-wrap items-center justify-end gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => decideWebsite('rejected')}
                  disabled={busy}
                  className="gap-1.5 border-red-200 text-red-600 hover:bg-red-50"
                >
                  <IconBan className="size-4" />
                  {t('modal.website.reject')}
                </Button>
                <Button
                  size="sm"
                  onClick={() => decideWebsite('approved')}
                  disabled={busy}
                  className="gap-1.5"
                >
                  <IconCircleCheck className="size-4" />
                  {isReviewing
                    ? t('modal.saving')
                    : t('modal.website.approve')}
                </Button>
              </div>

              {/* Inside the website block and after its footer, because the
                  address it configures is the one just decided on — and never
                  in the agency footer below, which decides something else. */}
              <WebsiteCrawlSetupSection
                channelId={agency.website.id}
                onConfigured={onChanged}
              />
            </div>
          ) : (
            <p className="text-[12px] leading-6 text-slate-500">
              {t('modal.website.empty')}
            </p>
          )}
        </Section>

        <Section title={t('modal.sections.instagram')}>
          {agency.instagram ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-700">
                <IconBrandInstagram className="size-4 text-slate-400" />
                <span dir="ltr">@{agency.instagram.username}</span>
              </span>
              <StateChip
                on={agency.instagram.status === 'connected'}
                onLabel={t('modal.instagram.connected')}
                offLabel={t('modal.instagram.reconnect')}
              />
            </div>
          ) : (
            <p className="text-[12px] leading-6 text-slate-500">
              {t('modal.instagram.empty')}
            </p>
          )}
        </Section>

        {/* J2: the previous decision, so "why is this one active?" has an answer. */}
        {agency.statusChangedAt && (
          <Section title={t('modal.sections.previousDecision')}>
            <p className="text-[12px] leading-6 text-slate-500">
              {agency.statusChangedBy
                ? t('modal.previousDecisionBy', {
                    status: t(`statuses.${agency.status}`),
                    date: format.dateTime(
                      new Date(agency.statusChangedAt),
                      'long',
                    ),
                    name: agency.statusChangedBy,
                  })
                : t('modal.previousDecision', {
                    status: t(`statuses.${agency.status}`),
                    date: format.dateTime(
                      new Date(agency.statusChangedAt),
                      'long',
                    ),
                  })}
            </p>
            {agency.statusReason && (
              <p className="rounded-xl bg-slate-50 px-3 py-2 text-[12px] leading-6 text-slate-600">
                {agency.statusReason}
              </p>
            )}
          </Section>
        )}

        <Section
          title={t('modal.sections.agencyStatus')}
          subtitle={t('modal.agencyStatusHint')}
        >
          <Input
            textarea
            rows={3}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder={t('modal.reasonPlaceholder')}
            error={error}
            disabled={busy}
          />
        </Section>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-4">
          <Button variant="outline" onClick={onClose} disabled={busy}>
            {t('modal.close')}
          </Button>
          {canSuspend && (
            <Button
              variant="outline"
              onClick={() => decide('suspended')}
              disabled={busy}
              className="gap-1.5 border-red-200 text-red-600 hover:bg-red-50"
            >
              <IconBan className="size-4" />
              {t('modal.suspend')}
            </Button>
          )}
          {canActivate && (
            <Button
              onClick={() => decide('active')}
              disabled={busy}
              className="gap-1.5"
            >
              <IconCircleCheck className="size-4" />
              {isLoading ? t('modal.saving') : t('modal.activate')}
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}

function Tier0Row({
  label,
  hint,
  checked,
  disabled,
  onToggle,
}: {
  label: string;
  hint: string;
  checked: boolean;
  disabled: boolean;
  onToggle: (next: boolean) => void;
}) {
  return (
    <label
      className={cn(
        'flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors',
        checked ? 'border-emerald-100 bg-emerald-50/40' : 'border-slate-100',
        disabled && 'cursor-not-allowed opacity-60',
      )}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onToggle(event.target.checked)}
        className="mt-0.5 size-4 shrink-0 accent-emerald-500"
      />
      <span className="min-w-0">
        <span className="block text-[13px] font-medium text-slate-700">
          {label}
        </span>
        <span className="mt-0.5 block text-[11px] leading-5 text-slate-400">
          {hint}
        </span>
      </span>
    </label>
  );
}

function Section({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-2">
      <h3 className="text-[13px] font-bold text-slate-700">{title}</h3>
      {subtitle && (
        <p className="text-[11px] leading-5 text-slate-400">{subtitle}</p>
      )}
      {children}
    </section>
  );
}

function Field({
  icon,
  label,
  value,
  dir,
}: {
  icon: ReactNode;
  label: string;
  value?: string;
  dir?: 'ltr';
}) {
  const t = useTranslations('dashboard.agencies');
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="text-slate-400">{icon}</span>
      <span className="text-slate-500">{label}:</span>
      {value ? (
        <span dir={dir} className="font-medium text-slate-700">
          {value}
        </span>
      ) : (
        <span className="inline-flex items-center gap-1 text-[12px] text-slate-400">
          <IconAlertTriangle className="size-3.5" />
          {t('modal.notRecorded')}
        </span>
      )}
    </div>
  );
}

function StateChip({
  on,
  onLabel,
  offLabel,
}: {
  on: boolean;
  onLabel: string;
  offLabel: string;
}) {
  return (
    <span
      className={cn(
        'rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1',
        on
          ? 'bg-emerald-50 text-emerald-700 ring-emerald-100'
          : 'bg-amber-50 text-amber-700 ring-amber-100',
      )}
    >
      {on ? onLabel : offLabel}
    </span>
  );
}
