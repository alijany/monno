import type { ManagerPayload } from '@/components/manager/manager.types';
import type {
  MyPartner,
  PartnerApplicationPayload,
  PartnerStatus,
} from '../partner/partner.types';

export interface PartnerOwnerContact {
  id: number;
  name?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  phone?: string | null;
  email?: string | null;
}

/** Staff-side creation: the application plus the manager who will own it. */
export interface CreatePartnerPayload extends PartnerApplicationPayload {
  owner: ManagerPayload;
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

/** What a partner has done since approval — mirrors `PartnerActivity` on the API. */
export interface PartnerActivity {
  selectedTours: number;
  /** `null` until the partner first saves their storefront page. */
  storefront: {
    publishedAt?: string;
    hasUnpublishedChanges: boolean;
  } | null;
  orders: { total: number; paid: number };
}

/** One partner, as the admin detail page reads it. */
export interface PartnerAdminDetail {
  partner: PartnerReviewItem;
  activity: PartnerActivity;
}

export type PartnerQueueFilter = PartnerStatus | 'all';

/**
 * `all` leads: this screen is the partner directory first. The pending queue
 * is one filter on it, not the page's whole job.
 */
export const PARTNER_QUEUE_FILTERS: PartnerQueueFilter[] = [
  'all',
  'pending',
  'approved',
  'rejected',
  'suspended',
];

export const DEFAULT_PARTNER_FILTER: PartnerQueueFilter = 'all';

/** Reads `?filter=` back, falling back to the directory for anything unknown. */
export function parsePartnerFilter(value: string | null): PartnerQueueFilter {
  return (
    PARTNER_QUEUE_FILTERS.find((item) => item === value) ??
    DEFAULT_PARTNER_FILTER
  );
}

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
