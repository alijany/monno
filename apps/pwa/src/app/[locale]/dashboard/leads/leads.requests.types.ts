/** Mirrors `apps/core-api/src/lead/dtos/traveler-request.dto.ts`. */

export type TravelerRequestStatus = 'pending' | 'accepted' | 'rejected';
export const TRAVELER_REQUEST_STATUSES: TravelerRequestStatus[] = [
  'pending',
  'accepted',
  'rejected',
];

export type TravelerRequestRejectReason =
  | 'spam'
  | 'duplicate'
  | 'not_actionable'
  | 'other';
export const TRAVELER_REQUEST_REJECT_REASONS: TravelerRequestRejectReason[] = [
  'spam',
  'duplicate',
  'not_actionable',
  'other',
];

export type TravelerRequestTransitionKind =
  | 'received'
  | 'accepted'
  | 'rejected'
  | 'restored';

export const TRAVELER_REQUEST_NOTE_MAX = 500;

export interface TravelerRequestTour {
  id: number | null;
  title: string | null;
  /** Whether the tour is on the public site right now. */
  publiclyListed: boolean;
}

export interface TravelerRequestSummary {
  id: number;
  status: TravelerRequestStatus;
  contactName: string | null;
  phone: string;
  messagePreview: string | null;
  tour: TravelerRequestTour;
  submittedAt: string;
  decidedAt: string | null;
  rejectReason: TravelerRequestRejectReason | null;
  leadId: number | null;
}

export interface TravelerRequestDetail extends TravelerRequestSummary {
  message: string | null;
  locale: 'fa' | 'en';
  consentAt: string;
  rejectNote: string | null;
  decidedBy: string | null;
  transitions: {
    kind: TravelerRequestTransitionKind;
    actor: string | null;
    reason: TravelerRequestRejectReason | null;
    at: string;
  }[];
}

export interface TravelerRequestListResponse {
  items: TravelerRequestSummary[];
  total: number;
  counts: Record<TravelerRequestStatus, number>;
}

export interface RejectTravelerRequestPayload {
  reason: TravelerRequestRejectReason;
  note?: string;
}

/** Status reads the same here as anywhere else: waiting, done, set aside. */
export const travelerRequestTone: Record<TravelerRequestStatus, string> = {
  pending: 'bg-amber-50 text-amber-700 ring-amber-100',
  accepted: 'bg-emerald-50 text-emerald-700 ring-emerald-100',
  rejected: 'bg-slate-50 text-slate-600 ring-slate-200',
};
