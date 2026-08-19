export enum AgencyInquiryKind {
  DEMO = 'demo',
  CONTACT = 'contact',
  /**
   * Raised from inside the panel by a signed-in member, not by a prospect.
   * Its own kind so an existing customer's fault report is never triaged as a
   * sales lead in the operator's single inbox view.
   */
  SUPPORT = 'support',
}

/**
 * What the public door may be told a request is. Pinned rather than derived
 * from the enum so that adding a panel-only kind never widens what an
 * unauthenticated caller can badge itself as.
 */
export const PUBLIC_AGENCY_INQUIRY_KINDS = [
  AgencyInquiryKind.DEMO,
  AgencyInquiryKind.CONTACT,
];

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
