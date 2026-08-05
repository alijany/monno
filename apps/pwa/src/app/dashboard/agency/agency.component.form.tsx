'use client';

import { cn } from '@/libs/style/style.util.helpers';
import { Button, Input } from '@/ui/atoms';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  IconBrandInstagram,
  IconCheck,
  IconInfoCircle,
} from '@tabler/icons-react';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'react-toastify';
import { z } from 'zod';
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

  const {
    register,
    handleSubmit,
    reset,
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
        await update(payload);
        toast.success('اطلاعات آژانس به‌روزرسانی شد');
      } else {
        await create(payload);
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

function toFormValues(agency: MyAgency | null): AgencyFormData {
  return {
    name: agency?.name ?? '',
    phone: agency?.phone ?? '',
    licenseNumber: agency?.licenseNumber ?? '',
  };
}
