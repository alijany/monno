import type { StorefrontPageData } from '../../s/storefront.types';
import { clientStorefrontParentHost } from '@/config/storefront.config';
import type { TourOrderStatus } from '@/components/booking/booking.constants';
import type { PartnerCommission } from '@/components/booking/booking.types';

/** Mirrors `PartnerStatus` on the API (`core-api/src/partner/partner.constants.ts`). */
export type PartnerStatus = 'pending' | 'approved' | 'rejected' | 'suspended';

export type PartnerChannelType =
  | 'website'
  | 'instagram'
  | 'telegram'
  | 'youtube'
  | 'other';

export const PARTNER_CHANNEL_TYPES: PartnerChannelType[] = [
  'instagram',
  'telegram',
  'website',
  'youtube',
  'other',
];

export interface PartnerChannel {
  type: PartnerChannelType;
  url: string;
}

export interface MyPartner {
  id: number;
  slug: string;
  displayName: string;
  bio?: string | null;
  channels: PartnerChannel[];
  audienceDescription: string;
  status: PartnerStatus;
  /** Present only with a rejection or a suspension — the reviewer wrote it for the applicant. */
  reviewNote?: string | null;
  reviewedAt?: string | null;
  appliedAt: string;
  /** True once approved: the storefront address is then permanent. */
  slugLocked: boolean;
}

/**
 * `GET /partners/me` answers 404 until someone applies. That is the first state
 * of this page, not a failure, so the hook folds it into the data.
 */
export interface MyPartnerState {
  partner: MyPartner | null;
}

export interface PartnerApplicationPayload {
  slug: string;
  displayName: string;
  bio?: string;
  channels: PartnerChannel[];
  audienceDescription: string;
}

export interface SlugAvailability {
  available: boolean;
  reason?: 'format' | 'reserved' | 'taken';
}

/**
 * The slug format the API enforces. The reserved list is deliberately not
 * copied here: the availability check reports it, and the API refuses it.
 */
export const PARTNER_SLUG_MIN = 3;
export const PARTNER_SLUG_MAX = 30;
export const PARTNER_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const PARTNER_CHANNELS_MAX = 5;

export const normalizeSlug = (value: string) => value.trim().toLowerCase();

/**
 * The host every approved storefront is served under
 * (docs/discovery/partner-tour-sales.md §Decisions of record, item 2).
 */
export const PARTNER_STOREFRONT_DOMAIN = clientStorefrontParentHost ?? 'monno.ir';

export const storefrontAddress = (slug: string) =>
  `${slug}.${PARTNER_STOREFRONT_DOMAIN}`;

/** One tone per status, shared by the applicant page and the admin queue. */
export const partnerStatusMeta: Record<PartnerStatus, { tone: string }> = {
  pending: { tone: 'bg-amber-50 text-amber-700 ring-amber-100' },
  approved: { tone: 'bg-emerald-50 text-emerald-700 ring-emerald-100' },
  rejected: { tone: 'bg-red-50 text-red-700 ring-red-100' },
  suspended: { tone: 'bg-red-50 text-red-700 ring-red-100' },
};

// --- offers and selection (E10-3) ------------------------------------------

/** Mirrors `PartnerOfferPolicy` on the API. */
export type PartnerOfferPolicy = 'standard_package_v1';
export type PartnerTourCapacity = 'available' | 'filled' | 'unknown';
export type PartnerTourPriceBasis = 'per_person' | 'per_room' | 'total' | 'unknown';

export interface PartnerTourPlace {
  cityId?: number;
  countryId?: number;
  nameEn: string;
  nameFa?: string;
}

export interface PartnerTourSummary {
  id: number;
  title?: string | null;
  destination?: string | null;
  place?: PartnerTourPlace;
  origin?: string | null;
  departureDate?: string | null;
  returnDate?: string | null;
  departureDateRaw?: string | null;
  returnDateRaw?: string | null;
  nights?: number | null;
  image?: string | null;
}

export interface PartnerOfferPrice {
  from?: number | null;
  to?: number | null;
  currency: string;
  /** Mixed-currency price: the second component of `from` and of `to`. */
  addOn?: number | null;
  addOnTo?: number | null;
  addOnCurrency?: string | null;
  basis: PartnerTourPriceBasis;
}

/** The server's per-traveler earnings, already floored. The client does no money arithmetic. */
export interface PartnerEarnings {
  basisPoints: number;
  currency: string;
  from: number;
  to?: number | null;
}

/**
 * How a traveler sent to this tour books it (core-api `PartnerBookingPath`):
 * pays at once on every choice, on some, or waits for the agency's quote.
 */
export type PartnerBookingPath = 'pay_now' | 'mixed' | 'quote';

export interface PartnerCatalogItem {
  offerId: number;
  tour: PartnerTourSummary;
  agencyName: string;
  price: PartnerOfferPrice;
  capacityStatus: PartnerTourCapacity;
  services?: string[] | null;
  cancellationPolicy: PartnerOfferPolicy;
  commissionBasisPoints: number;
  /** In toman; null while a foreign or mixed-currency price has no current rate. */
  earnings: PartnerEarnings | null;
  bookingPath: PartnerBookingPath;
  selected: boolean;
}

export interface PartnerCatalogResponse {
  items: PartnerCatalogItem[];
  total: number;
}

export type PartnerSelectionUnavailableReason =
  | 'closed'
  | 'departed'
  | 'source-removed'
  | 'agency_inactive'
  | 'currency_unsupported'
  | 'price_unknown'
  | 'not_listed';

export interface PartnerSelectionItem {
  offerId: number;
  position: number;
  selectedAt: string;
  available: boolean;
  reason?: PartnerSelectionUnavailableReason;
  tour: PartnerTourSummary;
  agencyName: string;
  price: PartnerOfferPrice;
  commissionBasisPoints: number;
  earnings: PartnerEarnings | null;
  bookingPath: PartnerBookingPath;
}

export interface PartnerSelectionResponse {
  items: PartnerSelectionItem[];
}

export interface PartnerCatalogFilters {
  destination?: string;
  departureTo?: string;
  limit: number;
  offset: number;
}

export const PARTNER_CATALOG_PAGE_SIZE = 12;

// --- attributed orders (E10-9) ---------------------------------------------

/** Mirrors core-api `PartnerTourOrder`; nothing in it identifies the traveler. */
export interface PartnerOrder {
  reference: string;
  tour: { id: number | null; title: string | null };
  createdAt: string;
  departureDate: string | null;
  travelerCount: number;
  status: TourOrderStatus;
  commissionBasisPoints: number;
  commission: PartnerCommission;
}

export interface PartnerOrderListResponse {
  items: PartnerOrder[];
  total: number;
  /** Over all of the partner's orders, not just this page. */
  totals: { pending: number; payable: number; currencyCode: string };
}

export const PARTNER_ORDERS_PAGE_SIZE = 20;

// --- storefront page (E10-6) -----------------------------------------------

export type StorefrontTemplateId = 'featured' | 'personal';

/**
 * The block types each template starts with, in order — how the settings page
 * recognises which template a page still is. Mirrors the API's
 * `storefront-page.templates.ts`.
 */
export const STOREFRONT_TEMPLATE_BLOCKS: Record<StorefrontTemplateId, string[]> = {
  featured: ['Hero', 'TourGrid', 'Faq'],
  personal: ['PartnerProfile', 'RichText', 'TourGrid'],
};

/** The owner's view of their storefront page (`GET /partners/me/storefront-page`). */
export interface MyStorefrontPage {
  /** The published page, or the default template when none is published. */
  page: StorefrontPageData;
  /** False while visitors still see the default template. */
  saved: boolean;
  version: number | null;
  publishedAt: string | null;
  logoUrl: string | null;
  /** The editor's unpublished work (brief 031), or null when there is none. */
  draftData: StorefrontPageData | null;
  draftUpdatedAt: string | null;
  draftLogoUrl: string | null;
  /** Public URLs of the hero photos the page and draft use, by asset key. */
  imageUrls: Record<string, string>;
}

export const STOREFRONT_LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
export const STOREFRONT_LOGO_MAX_BYTES = 1024 * 1024;
export const STOREFRONT_HERO_IMAGE_MAX_BYTES = 3 * 1024 * 1024;
