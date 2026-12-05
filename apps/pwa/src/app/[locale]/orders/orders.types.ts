import type {
  TourOrderDeclineReason,
  TourOrderPath,
  TourOrderPayment,
  TourOrderStatus,
} from '@/components/booking/booking.constants';
import type { TourOrderPricing } from '@/components/booking/booking.types';

/** Mirrors core-api `TravelerTourOrder`: the traveler's own view of one order. */
export interface TravelerTourOrder
  extends TourOrderPayment,
    TourOrderPricing {
  reference: string;
  status: TourOrderStatus;
  path: TourOrderPath;
  tour: { id: number | null; title: string | null; departureDate: string | null };
  variantLabel: string | null;
  agencyName: string;
  travelerCount: number;
  travelerNote: string | null;
  amountMinor: number | null;
  currencyCode: string | null;
  paymentDeadline: string | null;
  declineReason: TourOrderDeclineReason | null;
  declineNote: string | null;
  cancellationPolicy: 'standard_package_v1';
  canCancel: boolean;
  createdAt: string;
  confirmedAt: string | null;
  declinedAt: string | null;
  canceledAt: string | null;
  expiredAt: string | null;
  /** Methods checkout can start now; empty when payment is unavailable. */
  paymentMethods: string[];
  /** The agency's window to confirm a paid immediate booking. */
  finalDecisionHours: number;
}

/** `POST /payables/:publicId/payment-attempts` — the payment core's attempt view. */
export interface StartedPaymentAttempt {
  publicId: string;
  status: string;
  redirectUrl?: string;
}

export interface TravelerTourOrderListResponse {
  items: TravelerTourOrder[];
  total: number;
}
