export enum AgencyInquiryKind {
  DEMO = 'demo',
  CONTACT = 'contact',
}

/** A small, reversible operator workflow — this is an inbox, not a CRM. */
export enum AgencyInquiryStatus {
  NEW = 'new',
  CONTACTED = 'contacted',
  CLOSED = 'closed',
}

export enum AgencyInquiryLocale {
  FA = 'fa',
  EN = 'en',
}
