'use client';

import {
  InstantCheckoutField,
  PriceBasisField,
} from '@/components/pricing-settings/pricing-settings.component.fields';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { cn } from '@/libs/style/style.util.helpers';
import { Button, Input, RadioChoose } from '@/ui/atoms';
import {
  IconBan,
  IconCircleCheck,
  IconExternalLink,
  IconWorldWww,
} from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'react-toastify';
import {
  useReviewWebsite,
  useSetAgencyPricingSettings,
} from './agencies.api';
import { WebsiteCrawlSetupSection } from './agencies.component.crawl-setup';
import { DetailPanel, StateChip } from './agencies.component.parts';
import {
  AgencyReviewItem,
  AgencyReviewWebsite,
  ChannelContentLanguage,
  TIER0_ITEMS,
  Tier0Result,
  websiteReviewMeta,
} from './agencies.types';

const EMPTY_TIER0: Tier0Result = {
  publicHtml: false,
  stableUrls: false,
  discoverableListing: false,
  priceInText: false,
  politeCrawling: false,
};

/**
 * The decision about an *address*, never about the agency behind it (E4-10):
 * Tier-0 evidence, the site's content language, a note, and — once approved —
 * the crawl setup for that same address.
 */
export function AgencyWebsiteReview({
  agency,
  websiteDeclinedAt,
  onUpdated,
  onConfigured,
}: {
  agency: AgencyReviewItem;
  websiteDeclinedAt?: string;
  /** Hands back the row the server returned, so the page isn't stale. */
  onUpdated: (agency: AgencyReviewItem) => void;
  /** A crawl was set up: the page's sync and `linked` facts are about to change. */
  onConfigured: () => void;
}) {
  const t = useTranslations('dashboard.agencies');
  const format = useFormatter();

  return (
    <DetailPanel title={t('detail.sections.website')}>
      {agency.website ? (
        <WebsiteDecision
          // Keyed on the address and its last decision: a new URL is a new
          // review, and after a decision the form restarts from the evidence
          // the server now holds rather than what was ticked before it.
          key={`${agency.website.id}:${agency.website.url}:${agency.website.reviewedAt ?? ''}`}
          website={agency.website}
          onUpdated={onUpdated}
          onConfigured={onConfigured}
        />
      ) : (
        <div className="space-y-2">
          {websiteDeclinedAt && (
            <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-[12px] leading-6 text-slate-600">
              {t('detail.websiteDeclined', {
                date: format.dateTime(new Date(websiteDeclinedAt), 'long'),
              })}
            </p>
          )}
          <p className="text-[12px] leading-6 text-slate-500">
            {t('detail.website.empty')}
          </p>
        </div>
      )}
      <PricingSettings agency={agency} />
    </DetailPanel>
  );
}

/** The agency's own settings, not the address's: shown with or without a site. */
function PricingSettings({ agency }: { agency: AgencyReviewItem }) {
  const t = useTranslations('dashboard.pricingSettings');
  const tBooking = useTranslations('dashboard.bookingSettings');
  const { submit, isLoading } = useSetAgencyPricingSettings(agency.id);

  return (
    <div className="space-y-3 border-t border-line pt-3">
      <h3 className="text-[13px] font-bold text-slate-700">{t('title')}</h3>
      <PriceBasisField
        value={agency.defaultPriceBasis}
        onSave={submit}
        isSaving={isLoading}
      />
      <div>
        <p className="mb-2 text-sm font-semibold text-slate-800">
          {tBooking('title')}
        </p>
        <InstantCheckoutField
          value={agency.instantCheckout}
          onSave={submit}
          isSaving={isLoading}
        />
      </div>
    </div>
  );
}

function WebsiteDecision({
  website,
  onUpdated,
  onConfigured,
}: {
  website: AgencyReviewWebsite;
  onUpdated: (agency: AgencyReviewItem) => void;
  onConfigured: () => void;
}) {
  const t = useTranslations('dashboard.agencies');
  const format = useFormatter();
  const errorMessage = useApiErrorMessage();
  const [tier0, setTier0] = useState<Tier0Result>(
    website.review?.tier0 ?? EMPTY_TIER0,
  );
  const [contentLanguage, setContentLanguage] =
    useState<ChannelContentLanguage>(website.contentLanguage ?? 'fa');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | undefined>();
  const { submit, isLoading } = useReviewWebsite(website.id);

  const decide = async (decision: 'approved' | 'rejected') => {
    if (decision === 'rejected' && note.trim().length < 3) {
      setError(t('detail.validation.websiteReason'));
      return;
    }

    setError(undefined);
    try {
      const result = await submit({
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
      toast.success(
        decision === 'approved'
          ? t('detail.toast.websiteApproved')
          : t('detail.toast.websiteRejected'),
      );
    } catch (submitError) {
      setError(errorMessage(submitError, t('detail.errors.websiteDecision')));
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <a
          href={website.url}
          target="_blank"
          rel="noopener noreferrer nofollow"
          dir="ltr"
          className="inline-flex min-w-0 items-center gap-1.5 text-sm font-medium text-primary-700 hover:underline"
        >
          <IconWorldWww className="size-4 shrink-0" />
          <span className="truncate">
            {website.url.replace(/^https?:\/\//, '')}
          </span>
          <IconExternalLink className="size-3.5 shrink-0" />
        </a>
        <span
          className={cn(
            'rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1',
            websiteReviewMeta[website.reviewStatus].tone,
          )}
        >
          {t(`websiteStatuses.${website.reviewStatus}`)}
        </span>
        <StateChip
          on={website.crawlConsent}
          onLabel={t('detail.website.consentRecorded')}
          offLabel={t('detail.website.noConsent')}
        />
        {website.linked && (
          <StateChip on onLabel={t('detail.website.linked')} offLabel="" />
        )}
      </div>

      {!website.crawlConsent && (
        <p className="text-[12px] leading-6 text-amber-700">
          {t('detail.website.noConsentHint')}
        </p>
      )}

      {/* The last decision on *this* address — cleared whenever the agency
          points us at a different one. */}
      {website.reviewedAt && (
        <div className="space-y-1.5">
          <p className="text-[11px] text-slate-500">
            {website.reviewedBy
              ? t('detail.website.lastDecisionBy', {
                  date: format.dateTime(new Date(website.reviewedAt), 'long'),
                  name: website.reviewedBy,
                })
              : t('detail.website.lastDecisionUnknown', {
                  date: format.dateTime(new Date(website.reviewedAt), 'long'),
                })}
          </p>
          {website.reviewNote && (
            <p className="rounded-xl bg-slate-50 px-3 py-2 text-[12px] leading-6 text-slate-600">
              {website.reviewNote}
            </p>
          )}
        </div>
      )}

      <div className="space-y-2 border-t border-line pt-3">
        <p className="text-[11px] leading-5 text-slate-500">
          {t('detail.website.checkIntro')}
        </p>
        {TIER0_ITEMS.map((item) => (
          <Tier0Row
            key={item.key}
            label={t(`detail.tier0.${item.key}.label`)}
            hint={t(`detail.tier0.${item.key}.hint`)}
            checked={tier0[item.key]}
            disabled={isLoading}
            onToggle={(next) =>
              setTier0((prev) => ({ ...prev, [item.key]: next }))
            }
          />
        ))}
        {/* Check #1 in the standard, answered by data rather than re-asserted. */}
        <p className="flex items-start gap-2 pt-1 text-[11px] leading-5 text-slate-500">
          <IconCircleCheck className="mt-0.5 size-3.5 shrink-0" />
          {t('detail.website.consentCheckHint')}
        </p>
      </div>

      {/* Not a Tier-0 check — nothing here passes or fails. It is an
          observation the operator is already making while reading the site,
          and the public listing has no other way to learn it. */}
      <div className="space-y-2 border-t border-line pt-3">
        <p className="text-[13px] font-medium text-slate-700">
          {t('detail.website.contentLanguageLabel')}
        </p>
        <p className="text-[11px] leading-5 text-slate-500">
          {t('detail.website.contentLanguageHint')}
        </p>
        <RadioChoose
          value={contentLanguage}
          onChange={(value) =>
            setContentLanguage(value as ChannelContentLanguage)
          }
          disabled={isLoading}
          options={[
            {
              value: 'fa',
              label: t('detail.website.contentLanguageOptions.fa'),
            },
            {
              value: 'en',
              label: t('detail.website.contentLanguageOptions.en'),
            },
          ]}
        />
      </div>

      <Input
        textarea
        rows={2}
        value={note}
        onChange={(event) => setNote(event.target.value)}
        placeholder={t('detail.website.notePlaceholder')}
        aria-label={t('detail.website.notePlaceholder')}
        error={error}
        disabled={isLoading}
      />

      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => decide('rejected')}
          disabled={isLoading}
          className="gap-1.5 border-red-200 text-red-600 hover:bg-red-50"
        >
          <IconBan className="size-4" />
          {t('detail.website.reject')}
        </Button>
        <Button
          size="sm"
          onClick={() => decide('approved')}
          disabled={isLoading}
          className="gap-1.5"
        >
          <IconCircleCheck className="size-4" />
          {isLoading ? t('detail.saving') : t('detail.website.approve')}
        </Button>
      </div>

      {/* After the decision footer, because the address it configures is the
          one just decided on — and never beside the agency decision, which
          decides something else. */}
      <WebsiteCrawlSetupSection
        channelId={website.id}
        onConfigured={onConfigured}
      />
    </div>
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
        checked ? 'border-emerald-100 bg-emerald-50/40' : 'border-line',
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
        <span className="mt-0.5 block text-[11px] leading-5 text-slate-500">
          {hint}
        </span>
      </span>
    </label>
  );
}
