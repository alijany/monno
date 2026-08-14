export type AgencyInquiryKind = 'demo' | 'contact';
export type AgencyInquiryStatus = 'new' | 'contacted' | 'closed';
export type AgencyInquiryFilter = AgencyInquiryStatus | 'all';
export type AgencyInquiryLocale = 'fa' | 'en';

export interface AgencyInquiry {
  id: number;
  kind: AgencyInquiryKind;
  status: AgencyInquiryStatus;
  agencyName: string;
  contactName: string;
  phone: string;
  message?: string;
  locale: AgencyInquiryLocale;
  adminNote?: string;
  createdAt: string;
  updatedAt: string;
  statusChangedAt?: string;
  statusChangedBy?: string;
}

export interface AgencyInquiryResponse {
  items: AgencyInquiry[];
  total: number;
}

export interface UpdateAgencyInquiryPayload {
  status: AgencyInquiryStatus;
  adminNote?: string;
}

export const inquiryFilters: AgencyInquiryFilter[] = [
  'new',
  'contacted',
  'closed',
  'all',
];

export const inquiryStatusTone: Record<AgencyInquiryStatus, string> = {
  new: 'bg-amber-50 text-amber-700 ring-amber-100',
  contacted: 'bg-blue-50 text-blue-700 ring-blue-100',
  closed: 'bg-slate-100 text-slate-600 ring-slate-200',
};
