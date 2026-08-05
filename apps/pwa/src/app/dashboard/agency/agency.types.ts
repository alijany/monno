export type AgencyStatus = 'pending' | 'active' | 'suspended';

export interface MyAgency {
  id: number;
  name: string;
  status: AgencyStatus;
  phone?: string;
  licenseNumber?: string;
  /** Recorded when the Instagram account is connected, not typed by hand. */
  instagramHandle?: string;
  createdAt: string;
}

export interface MyAgencyResponse {
  agency: MyAgency | null;
}

export interface UpsertAgencyPayload {
  name: string;
  phone?: string;
  licenseNumber?: string;
}

/**
 * Status is stated, not hidden. A `pending` agency's tours are not listed
 * publicly (only ACTIVE agencies are — docs/engine/e7-public-site.md §2), and
 * an agency that doesn't know that would think the product is broken.
 */
export const agencyStatusMeta: Record<
  AgencyStatus,
  { label: string; hint: string; tone: string }
> = {
  pending: {
    label: 'در انتظار تأیید',
    hint: 'تا زمان تأیید، تورهای شما در صفحهٔ عمومی نمایش داده نمی‌شود. سایر بخش‌های پنل فعال است.',
    tone: 'bg-amber-50 text-amber-700 ring-amber-100',
  },
  active: {
    label: 'تأییدشده',
    hint: 'تورهای شما در صفحهٔ عمومی ورَوی نمایش داده می‌شود.',
    tone: 'bg-emerald-50 text-emerald-600 ring-emerald-100',
  },
  suspended: {
    label: 'معلق',
    hint: 'حساب آژانس شما موقتاً معلق است. با پشتیبانی تماس بگیرید.',
    tone: 'bg-red-50 text-red-600 ring-red-100',
  },
};
