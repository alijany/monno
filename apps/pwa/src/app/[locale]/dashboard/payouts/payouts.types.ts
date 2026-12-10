import type { PartnerCommission } from '@/components/booking/booking.types';

export const PAYOUT_FILTERS = ['due', 'paid_out'] as const;
export type PayoutFilter = (typeof PAYOUT_FILTERS)[number];
export const PAYOUT_PAGE_SIZE = 20;
export const PAYOUT_TRANSFER_REFERENCE_MAX = 64;

export interface PayoutQueueItem {
  reference: string;
  status: PayoutFilter;
  tour: { id: number | null; title: string | null; departureDate: string | null };
  agencyName: string;
  amountMinor: number | null;
  currencyCode: string;
  paidAt: string | null;
  finalConfirmedAt: string | null;
  commissionBasisPoints: number | null;
  /** The server's figure on what the traveler paid; null without a partner. */
  commission: PartnerCommission | null;
  partnerName: string | null;
  payoutAmountMinor: number | null;
  payoutTransferReference: string | null;
  paidOutAt: string | null;
  paidOutBy: string | null;
}

export interface PayoutQueueResponse {
  items: PayoutQueueItem[];
  total: number;
  counts: Record<PayoutFilter, number>;
}
