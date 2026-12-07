export type TourPriceBasis = 'per_person' | 'per_room' | 'total' | 'unknown';

/** Labels come from `dashboard.myTours.priceBasis`. */
export const priceBasisValues: TourPriceBasis[] = [
  'per_person',
  'per_room',
  'total',
  'unknown',
];

/** The agency's two booking settings; always written together. */
export interface PricingSettings {
  /** What a crawled price means when its page does not say. */
  defaultPriceBasis: TourPriceBasis;
  instantCheckout: boolean;
}
