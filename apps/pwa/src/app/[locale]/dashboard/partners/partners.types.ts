import type { MyPartner, PartnerStatus } from '../partner/partner.types';

export interface PartnerOwnerContact {
  id: number;
  name?: string | null;
  phone?: string | null;
  email?: string | null;
}

/** One queue row: the application plus who sent it and the latest decision. */
export interface PartnerReviewItem extends Omit<MyPartner, 'reviewNote'> {
  owner: PartnerOwnerContact;
  /** The latest decision's note, whatever the status. */
  reviewNote?: string | null;
  reviewedBy?: string | null;
  createdAt: string;
}

export interface PartnersReviewResponse {
  items: PartnerReviewItem[];
  total: number;
  limit: number;
  offset: number;
  counts: Record<PartnerStatus, number>;
}

export type PartnerQueueFilter = PartnerStatus | 'all';

export const PARTNER_QUEUE_FILTERS: PartnerQueueFilter[] = [
  'pending',
  'approved',
  'rejected',
  'suspended',
  'all',
];

export const PARTNER_QUEUE_PAGE_SIZE = 20;

export type PartnerDecision = 'approved' | 'rejected' | 'suspended';

export interface ChangePartnerStatusPayload {
  status: PartnerDecision;
  reviewNote?: string;
}

/** The decisions the API accepts from each status — mirrors `PARTNER_TRANSITIONS`. */
export const PARTNER_DECISIONS: Record<PartnerStatus, PartnerDecision[]> = {
  pending: ['approved', 'rejected'],
  approved: ['suspended'],
  suspended: ['approved'],
  rejected: [],
};

/** A rejection or suspension is read by the applicant, so it needs a note. */
export const NOTE_REQUIRED_DECISIONS: PartnerDecision[] = [
  'rejected',
  'suspended',
];
