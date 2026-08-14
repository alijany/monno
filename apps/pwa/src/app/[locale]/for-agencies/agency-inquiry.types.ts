export type AgencyInquiryKind = 'demo' | 'contact';
export type AgencyInquiryLocale = 'fa' | 'en';

export interface CreateAgencyInquiryPayload {
  kind: AgencyInquiryKind;
  agencyName: string;
  contactName: string;
  phone: string;
  message?: string;
  locale: AgencyInquiryLocale;
}

export interface CreateAgencyInquiryResponse {
  id: number;
  status: 'new';
  createdAt: string;
}
