import type {
  TourOrderDeclineReason,
  TourOrderPath,
  TourOrderStatus,
} from '@/components/booking/booking.constants';

/** Mirrors core-api `TravelerTourOrder`: the traveler's own view of one order. */
export interface TravelerTourOrder {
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
}

export interface TravelerTourOrderListResponse {
  items: TravelerTourOrder[];
  total: number;
}
