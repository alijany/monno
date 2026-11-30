import type {
  TourOrderDeclineReason,
  TourOrderRefundReason,
  TourOrderStatus,
} from '@/components/booking/booking.constants';

export type RefundQueueFilter = 'refund_pending' | 'refunded';

export const REFUND_QUEUE_FILTERS: RefundQueueFilter[] = ['refund_pending', 'refunded'];

export const REFUND_QUEUE_PAGE_SIZE = 20;

/** Mirrors the API's bound on the bank's transfer reference. */
export const REFUND_TRANSFER_REFERENCE_MAX = 64;

/** Mirrors core-api `TourOrderRefundQueueItem`. */
export interface RefundQueueItem {
  reference: string;
  status: TourOrderStatus;
  tour: { id: number | null; title: string | null; departureDate: string | null };
  agencyName: string;
  travelerName: string | null;
  /** Support calls the traveler here for the destination account. */
  contactPhone: string;
  amountMinor: number;
  currencyCode: string;
  settlementId: string | null;
  paidAt: string | null;
  refundReason: TourOrderRefundReason | null;
  declineReason: TourOrderDeclineReason | null;
  declineNote: string | null;
  refundRequestedAt: string | null;
  refundedAt: string | null;
  refundTransferReference: string | null;
  refundedBy: string | null;
}

export interface RefundQueueResponse {
  items: RefundQueueItem[];
  total: number;
  counts: Record<RefundQueueFilter, number>;
}
