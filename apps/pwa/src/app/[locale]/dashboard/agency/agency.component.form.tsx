'use client';

import { cn } from '@/libs/style/style.util.helpers';
import { Button, Input, ToggleSwitch } from '@/ui/atoms';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  IconBrandInstagram,
  IconCheck,
  IconInfoCircle,
  IconWorldWww,
} from '@tabler/icons-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useForm, UseFormRegister } from 'react-hook-form';
import { toast } from 'react-toastify';
import { z } from 'zod';
import {
  INVALID_URL_HINT,
  looksLikeUrl,
  websiteState,
  websiteStateMeta,
} from '../website/website.types';
import { useCreateMyAgency, useUpdateMyAgency } from './agency.api';
import { agencyStatusMeta, MyAgency } from './agency.types';

// Mirrors UpsertMyAgencyDto on the server — both sides must reject the same input.
const agencySchema = z.object({
  name: z
    .string()
    .min(2, 'نام آژانس را وارد کنید')
    .max(120, 'نام آژانس طولانی‌تر از حد مجاز است'),
  phone: z
    .string()
    .regex(/^0\d{9,10}$/, 'شماره تماس با ۰ شروع می‌شود و ۱۰ یا ۱۱ رقم است')
    .or(z.literal('')),
  licenseNumber: z.string().max(60, 'شمارهٔ مجوز طولانی است').or(z.literal('')),
  /**
   * Signup only. Optional, and a malformed value must not block signing up
   * with a useful error, so it's caught inline here rather than by a toast
   * after the whole request is rejected.
   */
  website: z
    .string()
    .max(255, 'آدرس وب‌سایت طولانی است')
    .refine((value) => !value.trim() || looksLikeUrl(value), INVALID_URL_HINT),
});

type AgencyFormData = z.infer<typeof agencySchema>;

/**
 * Agency identity (E4-1). Create and edit are one form: the fields are
 * identical, and an agency filling it the first time is doing the same job as
 * one correcting a phone number a month later.
 */
export function AgencyForm({
  agency,
  onSaved,
}: {
  agency: MyAgency | null;
  onSaved: () => void;
}) {
  const { submit: create, isLoading: isCreating } = useCreateMyAgency();
  const { submit: update, isLoading: isUpdating } = useUpdateMyAgency();
  const isSaving = isCreating || isUpdating;
  const [websiteConsent, setWebsiteConsent] = useState(true);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isDirty },
  } = useForm<AgencyFormData>({
    resolver: zodResolver(agencySchema),
    defaultValues: toFormValues(agency),
  });

  useEffect(() => {
    reset(toFormValues(agency));
  }, [agency, reset]);

  const onSubmit = async (data: AgencyFormData) => {
    const payload = {
      name: data.name.trim(),
      phone: data.phone || undefined,
      licenseNumber: data.licenseNumber || undefined,
    };

    try {
      if (agency) {
        // Identity only. The website has its own endpoint so that editing a
        // phone number can never carry a change of crawl consent with it.
        await update(payload);
        toast.success('اطلاعات آژانس به‌روزرسانی شد');
      } else {
        const website = data.website.trim();
        await create({
          ...payload,
          website: website || undefined,
          websiteCrawlConsent: website ? websiteConsent : undefined,
        });
        toast.success('آژانس شما ثبت شد');
      }
      reset(data);
      onSaved();
    } catch (error) {
      toast.error(
        (error as { message?: string })?.message ?? 'ذخیرهٔ اطلاعات انجام نشد',
      );
    }
  };

  const status = agency ? agencyStatusMeta[agency.status] : null;

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="rounded-3xl border border-slate-100 bg-white p-4 shadow-sm lg:p-6"
    >
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 lg:text-2xl">
            مشخصات آژانس
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {agency
              ? 'این اطلاعات، هویت آژانس شما در ورَوی است.'
              : 'برای شروع، آژانس خود را ثبت کنید.'}
          </p>
        </div>
        <Button type="submit" size="sm" disabled={!isDirty || isSaving} className="gap-1.5">
          <IconCheck className="size-4" />
          {isSaving ? 'در حال ذخیره...' : agency ? 'ذخیره' : 'ثبت آژانس'}
        </Button>
      </div>

      {status && (
        <div className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl bg-slate-50 px-4 py-3">
          <span className="text-sm text-slate-500">وضعیت:</span>
          <span
            className={cn(
              'rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1',
              status.tone,
            )}
          >
            {status.label}
          </span>
          <span className="text-xs leading-5 text-slate-500">
            {status.hint}
          </span>
        </div>
      )}

      <div className="space-y-5">
        <Input
          label="نام آژانس"
          placeholder="مثلاً آژانس مسافرتی آسمان آبی"
          {...register('name')}
          error={errors.name?.message}
          disabled={isSaving}
        />

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Input
            label="شماره تماس آژانس"
            placeholder="۰۲۱۱۲۳۴۵۶۷۸"
            dir="ltr"
            className="text-left"
            {...register('phone')}
            error={errors.phone?.message}
            disabled={isSaving}
          />
          <Input
            label="شمارهٔ مجوز (اختیاری)"
            placeholder="شمارهٔ مجوز بند ب"
            {...register('licenseNumber')}
            error={errors.licenseNumber?.message}
            disabled={isSaving}
          />
        </div>

        <p className="flex items-start gap-2 text-xs leading-5 text-slate-500">
          <IconInfoCircle className="mt-0.5 size-4 shrink-0" />
          شمارهٔ تماس، راه ارتباطی مسافر با شماست و روی تورهای عمومی شما نمایش
          داده می‌شود.
        </p>

        {/*
          Asked at signup because that is the cheapest moment to capture it
          (E4-8) — but only here. Once the agency exists the website moves to its
          own surface, so that saving a corrected phone number can never
          re-affirm or withdraw crawl consent as a side effect.
        */}
        {agency ? (
          <WebsiteSummary agency={agency} />
        ) : (
          <WebsiteFields
            register={register}
            error={errors.website?.message}
            hasUrl={!!watch('website')?.trim()}
            consent={websiteConsent}
            onConsentChange={setWebsiteConsent}
            disabled={isSaving}
          />
        )}

        {agency?.instagramHandle && (
          <div className="flex items-center gap-2 rounded-2xl bg-slate-50 px-4 py-3 text-sm text-slate-600">
            <IconBrandInstagram className="size-4 shrink-0 text-slate-400" />
            <span>حساب اینستاگرام ثبت‌شده:</span>
            <span dir="ltr" className="font-medium text-slate-800">
              @{agency.instagramHandle}
            </span>
          </div>
        )}
      </div>
    </form>
  );
}

/**
 * Signup's website block. The consent switch appears only once an address is
 * typed — asking permission to read a site nobody named is noise on the very
 * first screen an agency sees.
 */
function WebsiteFields({
  register,
  error,
  hasUrl,
  consent,
  onConsentChange,
  disabled,
}: {
  register: UseFormRegister<AgencyFormData>;
  error?: string;
  hasUrl: boolean;
  consent: boolean;
  onConsentChange: (value: boolean) => void;
  disabled: boolean;
}) {
  return (
    <div className="space-y-3 rounded-2xl border border-slate-100 p-4">
      <div>
        <p className="flex items-center gap-2 font-medium text-slate-800">
          <IconWorldWww className="size-4 text-slate-400" />
          وب‌سایت آژانس (اختیاری)
        </p>
        <p className="mt-1 text-xs leading-5 text-slate-500">
          اگر تورهای شما روی وب‌سایتتان منتشر می‌شود، می‌توانیم آن‌ها را از
          همان‌جا بخوانیم. اگر وب‌سایت ندارید، این بخش را خالی بگذارید — بقیهٔ
          پنل بدون آن هم کار می‌کند.
        </p>
      </div>

      <Input
        placeholder="example.com"
        dir="ltr"
        className="text-left"
        {...register('website')}
        error={error}
        disabled={disabled}
      />

      {hasUrl && (
        <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl bg-slate-50 px-3.5 py-3">
          <div className="min-w-0 grow">
            <p className="text-sm font-semibold text-slate-800">
              اجازه می‌دهم تورهای این سایت خوانده شود
            </p>
            <p className="mt-0.5 text-xs leading-5 text-slate-500">
              بدون این اجازه آدرس ثبت می‌شود، اما چیزی از سایت شما خوانده
              نمی‌شود.
            </p>
          </div>
          <ToggleSwitch
            checked={consent}
            onChange={onConsentChange}
            disabled={disabled}
            onColor="bg-emerald-500"
            aria-label="اجازهٔ خواندن تورها از وب‌سایت"
          />
        </div>
      )}
    </div>
  );
}

/** After signup the website is read-only here, with its own surface one tap away. */
function WebsiteSummary({ agency }: { agency: MyAgency }) {
  const state = agency.website ? websiteState(agency.website) : null;

  return (
    <Link
      href="/dashboard/website"
      className="flex items-center justify-between gap-3 rounded-2xl bg-slate-50 px-4 py-3 text-sm text-slate-600 transition hover:bg-slate-100"
    >
      <span className="flex min-w-0 items-center gap-2">
        <IconWorldWww className="size-4 shrink-0 text-slate-400" />
        <span className="shrink-0">وب‌سایت:</span>
        {agency.website ? (
          <>
            <span
              dir="ltr"
              className="truncate font-medium text-slate-800"
            >
              {agency.website.url.replace(/^https?:\/\//, '')}
            </span>
            {state && (
              <span
                className={cn(
                  'shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1',
                  websiteStateMeta[state].tone,
                )}
              >
                {websiteStateMeta[state].label}
              </span>
            )}
          </>
        ) : (
          <span className="text-slate-500">ثبت نشده</span>
        )}
      </span>
      <span className="shrink-0 text-xs font-medium text-primary-700">
        مدیریت وب‌سایت
      </span>
    </Link>
  );
}

function toFormValues(agency: MyAgency | null): AgencyFormData {
  return {
    name: agency?.name ?? '',
    phone: agency?.phone ?? '',
    licenseNumber: agency?.licenseNumber ?? '',
    website: '',
  };
}
