export type TourPriceBasis = 'per_person' | 'per_room' | 'total' | 'unknown';

/** Labels come from `dashboard.myTours.priceBasis`. */
export const priceBasisValues: TourPriceBasis[] = [
  'per_person',
  'per_room',
  'total',
  'unknown',
];

/** The agency's two pricing settings, each saved on its own. */
export interface PricingSettings {
  /** What a crawled price means when its page does not say. */
  defaultPriceBasis: TourPriceBasis;
  /** Whether new bookings are paid at once by default; a tour may override it. */
  instantCheckout: boolean;
}
