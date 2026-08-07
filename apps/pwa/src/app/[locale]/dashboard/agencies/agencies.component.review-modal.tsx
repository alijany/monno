'use client';

import { cn } from '@/libs/style/style.util.helpers';
import { Button, Input } from '@/ui/atoms';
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
import { toast } from 'react-toastify';
import { useChangeAgencyStatus } from './agencies.api';
import {
  AgencyReviewItem,
  reviewStatusMeta,
  TIER0_ITEMS,
  Tier0Check,
  Tier0Result,
} from './agencies.types';

const EMPTY_TIER0: Tier0Result = {
  publicHtml: false,
  stableUrls: false,
  discoverableListing: false,
  priceInText: false,
  politeCrawling: false,
};

/**
 * Everything needed to decide, plus the decision itself. Ordered the way the
 * question is actually answered: who are they → what did they give us → what did
 * we decide last time → what do we decide now.
 */
export function AgencyReviewModal({
  agency,
  onClose,
  onChanged,
}: {
  agency: AgencyReviewItem | null;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [reason, setReason] = useState('');
  const [tier0, setTier0] = useState<Tier0Result>(EMPTY_TIER0);
  const [error, setError] = useState<string | undefined>();
  const { submit, isLoading } = useChangeAgencyStatus(agency?.id ?? 0);

  // A fresh decision each time the modal opens — never the last agency's text.
  useEffect(() => {
    setReason('');
    setError(undefined);
    setTier0(agency?.website?.review?.tier0 ?? EMPTY_TIER0);
  }, [agency]);

  if (!agency) return null;

  const decide = async (status: 'active' | 'suspended') => {
    if (reason.trim().length < 3) {
      setError('دلیل تصمیم را بنویسید — همین متن، پاسخِ «چرا؟» در آینده است.');
      return;
    }

    setError(undefined);
    try {
      await submit({
        status,
        reason: reason.trim(),
        // Tier-0 assesses the website; an agency without one is decided without it.
        tier0: agency.website ? tier0 : undefined,
      });
      onChanged();
      onClose();
      toast.success(
        status === 'active' ? 'آژانس فعال شد' : 'آژانس معلق شد',
      );
    } catch (submitError) {
      setError(
        (submitError as { message?: string })?.message ??
          'ثبت تصمیم انجام نشد',
      );
    }
  };

  const canActivate = agency.status !== 'active';
  const canSuspend = agency.status !== 'suspended';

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
                {reviewStatusMeta[agency.status].label}
              </span>
            </div>
            <p className="mt-1 text-[12px] text-slate-400">
              فعال‌سازی یعنی تورهای این آژانس در صفحهٔ عمومی ورَوی دیده می‌شود.
            </p>
          </div>
          <Button variant="outline" className="!px-2" onClick={onClose}>
            <IconX className="size-4" />
          </Button>
        </div>

        <Section title="مشخصات">
          <Field
            icon={<IconPhone className="size-4" />}
            label="شماره تماس"
            value={agency.phone}
            dir="ltr"
          />
          <Field
            icon={<IconCertificate className="size-4" />}
            label="شمارهٔ مجوز"
            value={agency.licenseNumber}
          />
          {agency.notes && (
            <p className="rounded-xl bg-slate-50 px-3 py-2 text-[12px] leading-6 text-slate-500">
              یادداشت داخلی: {agency.notes}
            </p>
          )}
        </Section>

        <Section title="وب‌سایت">
          {agency.website ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={agency.website.url}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  dir="ltr"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
                >
                  <IconWorldWww className="size-4" />
                  {agency.website.url.replace(/^https?:\/\//, '')}
                  <IconExternalLink className="size-3.5" />
                </a>
                <StateChip
                  on={agency.website.crawlConsent}
                  onLabel="رضایت خزش ثبت شده"
                  offLabel="بدون رضایت خزش"
                />
                {agency.website.linked && (
                  <StateChip on onLabel="به هدف خزش متصل" offLabel="" />
                )}
              </div>
              {!agency.website.crawlConsent && (
                <p className="text-[12px] leading-6 text-amber-700">
                  بدون رضایت، چیزی از این سایت خوانده نمی‌شود. این مانع فعال‌سازی
                  نیست.
                </p>
              )}
            </>
          ) : (
            <p className="text-[12px] leading-6 text-slate-500">
              وب‌سایتی معرفی نشده است. این کاملاً عادی است — نیمهٔ اینستاگرامی
              محصول بدون سایت کار می‌کند و تورها را می‌توان دستی ثبت کرد. مانع
              فعال‌سازی نیست.
            </p>
          )}
        </Section>

        <Section title="اینستاگرام">
          {agency.instagram ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-700">
                <IconBrandInstagram className="size-4 text-slate-400" />
                <span dir="ltr">@{agency.instagram.username}</span>
              </span>
              <StateChip
                on={agency.instagram.status === 'connected'}
                onLabel="اتصال سالم"
                offLabel="نیازمند اتصال مجدد"
              />
            </div>
          ) : (
            <p className="text-[12px] leading-6 text-slate-500">
              حساب اینستاگرامی متصل نشده است.
            </p>
          )}
        </Section>

        {/* J2: the previous decision, so "why is this one active?" has an answer. */}
        {agency.statusChangedAt && (
          <Section title="تصمیم قبلی">
            <p className="text-[12px] leading-6 text-slate-500">
              {reviewStatusMeta[agency.status].label} در{' '}
              {formatDate(agency.statusChangedAt)}
              {agency.statusChangedBy && ` توسط ${agency.statusChangedBy}`}
            </p>
            {agency.statusReason && (
              <p className="rounded-xl bg-slate-50 px-3 py-2 text-[12px] leading-6 text-slate-600">
                {agency.statusReason}
              </p>
            )}
          </Section>
        )}

        {agency.website && (
          <Section
            title="بررسی فنی وب‌سایت (Tier 0)"
            subtitle="سایت را باز کنید و موارد زیر را واقعاً ببینید. رد شدن یک مورد، ایرادِ همان کانال وب‌سایت است — نه دلیل ردکردن آژانس."
          >
            <div className="flex flex-col gap-2">
              {TIER0_ITEMS.map((item) => (
                <Tier0Row
                  key={item.key}
                  item={item}
                  checked={tier0[item.key]}
                  disabled={isLoading}
                  onToggle={(next) =>
                    setTier0((prev) => ({ ...prev, [item.key]: next }))
                  }
                />
              ))}
              {/* Check #1 in the standard, answered by data rather than re-asserted. */}
              <p className="flex items-start gap-2 pt-1 text-[11px] leading-5 text-slate-400">
                <IconCircleCheck className="mt-0.5 size-3.5 shrink-0" />
                «رضایت ثبت‌شده» از روی خودِ کانال خوانده می‌شود و اینجا دوباره
                پرسیده نمی‌شود.
              </p>
              {agency.website.review && (
                <p className="text-[11px] text-slate-400">
                  آخرین بررسی: {formatDate(agency.website.review.checkedAt)}
                </p>
              )}
            </div>
          </Section>
        )}

        <Section title="دلیل تصمیم">
          <Input
            textarea
            rows={3}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="مثلاً: مجوز بررسی شد، سایت Tier 0 را پاس می‌کند، تماس تلفنی انجام شد."
            error={error}
            disabled={isLoading}
          />
        </Section>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-4">
          <Button variant="outline" onClick={onClose} disabled={isLoading}>
            انصراف
          </Button>
          {canSuspend && (
            <Button
              variant="outline"
              onClick={() => decide('suspended')}
              disabled={isLoading}
              className="gap-1.5 border-red-200 text-red-600 hover:bg-red-50"
            >
              <IconBan className="size-4" />
              تعلیق
            </Button>
          )}
          {canActivate && (
            <Button
              onClick={() => decide('active')}
              disabled={isLoading}
              className="gap-1.5"
            >
              <IconCircleCheck className="size-4" />
              {isLoading ? 'در حال ثبت...' : 'تأیید و فعال‌سازی'}
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}

function Tier0Row({
  item,
  checked,
  disabled,
  onToggle,
}: {
  item: { key: Tier0Check; label: string; hint: string };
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
          {item.label}
        </span>
        <span className="mt-0.5 block text-[11px] leading-5 text-slate-400">
          {item.hint}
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
          ثبت نشده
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

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString('fa-IR', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}
