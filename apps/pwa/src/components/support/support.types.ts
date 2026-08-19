export type SupportInquiryLocale = 'fa' | 'en';

export interface CreateSupportInquiryPayload {
  message: string;
  phone: string;
  locale: SupportInquiryLocale;
}

export interface CreateSupportInquiryResponse {
  id: number;
  status: 'new';
  createdAt: string;
}
