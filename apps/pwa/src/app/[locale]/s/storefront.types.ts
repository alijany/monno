import type { PublicTour } from '../tours/tours.types';
import type { StorefrontTheme } from '@/libs/storefront/storefront.theme';
import type manifest from './storefront.page.manifest.json';

/**
 * A partner storefront as the public API returns it (E10-4) — mirrors the
 * backend's `PublicStorefront`. No owner, review or earnings data exists here.
 */
export interface PublicStorefront {
  slug: string;
  displayName: string;
  bio?: string;
  channels: { type: string; url: string }[];
  /** The home page document (E10-6): published, or the default template. */
  page: StorefrontPageData;
  /** The page's logo, or null for the name-only header. */
  logoUrl: string | null;
  /** Public URLs of the page's hero photos, by asset key. */
  imageUrls: Record<string, string>;
}

// --- page document (E10-6) -------------------------------------------------
// Mirrors the API's `storefront-page.validator.ts`, which is the authority on
// what a page may hold. Block, field and theme names are shared through
// `storefront.page.manifest.json`; a core-api test fails when they drift.

export type StorefrontBlockType = keyof (typeof manifest)['blocks'];
export type { StorefrontTheme };

/** The Tiptap JSON subset a RichText block holds — never HTML. */
export interface RichTextMark {
  type: 'bold' | 'italic' | 'link';
  attrs?: { href: string };
}
export interface RichTextNode {
  type:
    | 'doc'
    | 'paragraph'
    | 'heading'
    | 'bulletList'
    | 'orderedList'
    | 'listItem'
    | 'text';
  attrs?: { level?: 2 | 3; start?: number };
  content?: RichTextNode[];
  text?: string;
  marks?: RichTextMark[];
}

/** Each block's props, keyed by block type, as Puck's `Config` wants them. */
export interface StorefrontBlockProps {
  Hero: { title: string; subtitle: string; imageAssetKey?: string };
  /** No fields: it renders the partner record. */
  PartnerProfile: Record<never, never>;
  TourGrid: { heading: string; maxItems: number; showFilters: boolean };
  RichText: { doc: RichTextNode };
  Faq: { items: { question: string; answer: string }[] };
}

export interface StorefrontPageRoot {
  theme: StorefrontTheme;
  logoAssetKey?: string;
  /** The color a `custom` theme is derived from. */
  brandColor?: string;
}

export interface StorefrontPageData {
  root: { props: StorefrontPageRoot };
  content: {
    [Type in StorefrontBlockType]: {
      type: Type;
      props: StorefrontBlockProps[Type] & { id: string };
    };
  }[StorefrontBlockType][];
}

/**
 * A tour on a storefront: the public tour shape with the agency's phone,
 * Instagram handle and website already removed by the API. Typed as
 * `PublicTour` so the tour card and detail render it unchanged; the absent
 * fields are optional there.
 */
export type StorefrontTour = PublicTour;

/**
 * The storefront's tour page data: the tour plus the signed token its Monno
 * action carries to the attribution claim on the main site (E10-5).
 */
export type StorefrontTourDetail = StorefrontTour & { handoffToken: string };

export interface StorefrontOrigin {
  cityId: number;
  nameEn: string;
  nameFa?: string;
}

export interface StorefrontToursResponse {
  items: StorefrontTour[];
  total: number;
  origins: StorefrontOrigin[];
  /** The lowest and highest plain toman from-price over the listing. */
  priceRange: StorefrontPriceRange | null;
}

export interface StorefrontPriceRange {
  min: number;
  max: number;
}

/** A price filter: either bound may be open. */
export interface StorefrontPriceBounds {
  min?: number;
  max?: number;
}

export type StorefrontDepartureWindow = 'any' | 'month' | 'quarter';

/** The filters a storefront visitor sets. */
export interface StorefrontFilters {
  /**
   * Upper departure bound as an ISO instant, fixed when the visitor picks a
   * window — never recomputed per render, or the request key would change on
   * every render and refetch forever.
   */
  departureTo?: string;
  origin?: number;
  priceMin?: number;
  priceMax?: number;
  page: number;
}

export const STOREFRONT_PAGE_SIZE = 12;
