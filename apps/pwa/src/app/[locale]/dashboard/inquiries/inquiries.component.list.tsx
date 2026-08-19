'use client';

import { cn } from '@/libs/style/style.util.helpers';
import { Button, Input } from '@/ui/atoms';
import {
  IconBuildingStore,
  IconCalendarTime,
  IconCheck,
  IconMessageCircle,
  IconPhone,
  IconRotateClockwise,
} from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'react-toastify';
import { useUpdateAgencyInquiry } from './inquiries.api';
import {
  AgencyInquiry,
  AgencyInquiryStatus,
  inquiryKindTone,
  inquiryStatusTone,
} from './inquiries.types';

export function InquiryList({
  inquiries,
  onChanged,
}: {
  inquiries: AgencyInquiry[];
  onChanged: () => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      {inquiries.map((inquiry) => (
        <InquiryCard
          key={inquiry.id}
          inquiry={inquiry}
          onChanged={onChanged}
        />
      ))}
    </div>
  );
}

function InquiryCard({
  inquiry,
  onChanged,
}: {
  inquiry: AgencyInquiry;
  onChanged: () => void;
}) {
  const t = useTranslations('dashboard.inquiries');
  const format = useFormatter();
  const { submit, isLoading } = useUpdateAgencyInquiry(inquiry.id);
  const [note, setNote] = useState(inquiry.adminNote ?? '');
  const [error, setError] = useState<string | null>(null);

  const save = async (status: AgencyInquiryStatus, noteOnly = false) => {
    setError(null);
    try {
      await submit({
        status,
        adminNote: note.trim(),
      });
      toast.success(noteOnly ? t('noteSaved') : t('updated'));
      onChanged();
    } catch {
      setError(t('updateError'));
    }
  };

  const createdAt = new Date(inquiry.createdAt);

  return (
    <article className="rounded-2xl border border-slate-100 bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-bold text-slate-900">{inquiry.agencyName}</h2>
            <span
              className={cn(
                'rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1',
                inquiryKindTone[inquiry.kind],
              )}
            >
              {t(`kinds.${inquiry.kind}`)}
            </span>
            <span
              className={cn(
                'rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1',
                inquiryStatusTone[inquiry.status],
              )}
            >
              {t(`statuses.${inquiry.status}`)}
            </span>
          </div>
          <p className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500">
            <IconCalendarTime className="size-3.5" stroke={1.8} aria-hidden />
            {t('submittedAt', {
              date: format.dateTime(createdAt, 'short'),
              time: format.dateTime(createdAt, 'time'),
            })}
          </p>
        </div>
        <span className="rounded-full bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-500 ring-1 ring-slate-100">
          {t(`locales.${inquiry.locale}`)}
        </span>
      </div>

      <div className="mt-4 grid gap-3 rounded-xl bg-slate-50 p-3.5 sm:grid-cols-2">
        <ContactFact
          icon={<IconBuildingStore className="size-4" stroke={1.8} />}
          label={t('contactName')}
        >
          {inquiry.contactName}
        </ContactFact>
        <ContactFact
          icon={<IconPhone className="size-4" stroke={1.8} />}
          label={t('phone')}
        >
          <a
            href={`tel:${inquiry.phone}`}
            dir="ltr"
            className="font-semibold text-primary-700 underline decoration-primary-200 underline-offset-4 hover:text-primary-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {inquiry.phone}
          </a>
        </ContactFact>
      </div>

      <div className="mt-4">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
          <IconMessageCircle className="size-4" stroke={1.8} aria-hidden />
          {t('message')}
        </p>
        <p className="mt-1.5 whitespace-pre-wrap text-sm leading-7 text-slate-600">
          {inquiry.message || t('noMessage')}
        </p>
      </div>

      <details className="mt-4 rounded-xl border border-slate-100 bg-white p-3.5">
        <summary className="cursor-pointer text-[13px] font-semibold text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
          {t('note.summary')}
        </summary>
        <div className="mt-4">
          <Input
            textarea
            rows={3}
            label={t('note.label')}
            placeholder={t('note.placeholder')}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            disabled={isLoading}
          />
          <Button
            size="sm"
            variant="outline"
            className="mt-3"
            disabled={isLoading}
            onClick={() => save(inquiry.status, true)}
          >
            {isLoading ? t('actions.saving') : t('note.save')}
          </Button>
        </div>
      </details>

      {inquiry.statusChangedAt && inquiry.statusChangedBy && (
        <p className="mt-3 text-[11px] text-slate-400">
          {t('audit', {
            date: format.dateTime(new Date(inquiry.statusChangedAt), 'short'),
            name: inquiry.statusChangedBy,
          })}
        </p>
      )}

      {error && (
        <p className="mt-3 text-sm text-red-600" role="alert">
          {error}
        </p>
      )}

      <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
        {inquiry.status === 'new' && (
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
        {inquiry.status === 'contacted' && (
          <>
            <Button
              size="sm"
              disabled={isLoading}
              onClick={() => save('closed')}
            >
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
        {inquiry.status === 'closed' && (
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

function ContactFact({
  icon,
  label,
  children,
}: {
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-2.5 text-sm">
      <span className="mt-0.5 text-slate-400" aria-hidden>
        {icon}
      </span>
      <span>
        <span className="block text-[11px] text-slate-400">{label}</span>
        <span className="mt-0.5 block text-slate-700">{children}</span>
      </span>
    </div>
  );
}
