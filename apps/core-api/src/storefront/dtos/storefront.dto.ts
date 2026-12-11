import { Type } from 'class-transformer';
import {
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  Max,
  Min,
} from 'class-validator';
import { PartnerChannel } from 'src/partner/partner.constants';
import { AppLocale, SUPPORTED_LOCALES } from 'src/libs/i18n/i18n.constants';
import { PublicTour } from 'src/tour/dtos/public-tour.dto';
import type { StorefrontPageData } from '../storefront-page.validator';

/**
 * A partner storefront as a traveler sees it (E10-4): who is promoting, in
 * their own words. Nothing about the owner's account, the partnership's
 * review or what the partner earns crosses this boundary.
 */
export interface PublicStorefront {
  slug: string;
  displayName: string;
  bio?: string;
  channels: PartnerChannel[];
  /**
   * The home page document (E10-6): the partner's published page, or the
   * default template filled with their name. Layout and copy only — tours
   * come from `/tours` when the page renders.
   */
  page: StorefrontPageData;
  /** The page's logo as a public URL, or null for the name-only header. */
  logoUrl: string | null;
  /** Public URLs of the page's hero photos, by asset key. */
  imageUrls: Record<string, string>;
}

export class StorefrontQueryDto {
  /** Language of the default template's placeholder copy; absent means `fa`. */
  @IsIn(SUPPORTED_LOCALES)
  @IsOptional()
  language?: AppLocale;
}

/**
 * A selected tour on a storefront: the public tour projection without the
 * agency's direct contacts. A storefront sends the traveler on to Monno, so
 * the agency's phone, Instagram handle and website (`sourceUrl`) are removed
 * here rather than hidden by the page — the JSON is public too.
 */
export type StorefrontTour = Omit<PublicTour, 'sourceUrl' | 'agency'> & {
  agency: { name: string };
};

/**
 * One storefront tour, with the signed token its Monno action carries to
 * `GET /public/partner-attribution/claim` (E10-5).
 */
export type StorefrontTourDetail = StorefrontTour & { handoffToken: string };

/** A departure city present among the storefront's listed tours. */
export interface StorefrontOrigin {
  cityId: number;
  nameEn: string;
  nameFa?: string;
}

export interface StorefrontToursResponse {
  items: StorefrontTour[];
  total: number;
  /**
   * The origin-city choices for this storefront in this language, over the
   * whole listing rather than the filtered page, so picking one never makes
   * the others disappear.
   */
  origins: StorefrontOrigin[];
  /**
   * The lowest and highest plain toman from-price over the same listing, the
   * only prices a price bound compares; null when none has one.
   */
  priceRange: { min: number; max: number } | null;
}

/**
 * Storefront browse filters. Prices are toman and compare against the tour's
 * from-price; a bounded search therefore keeps plain toman prices only, since
 * a listed offer may be priced in a foreign or mixed currency (`listedOfferWhere`).
 */
export class StorefrontToursQueryDto {
  /** Same one-language rule as `GET /public/tours`; absent means `fa`. */
  @IsIn(SUPPORTED_LOCALES)
  @IsOptional()
  language?: AppLocale;

  @IsDateString()
  @IsOptional()
  departureFrom?: string;

  @IsDateString()
  @IsOptional()
  departureTo?: string;

  @IsInt()
  @Min(1)
  @Type(() => Number)
  @IsOptional()
  originCityId?: number;

  @IsInt()
  @Min(0)
  @Type(() => Number)
  @IsOptional()
  priceMin?: number;

  @IsInt()
  @Min(0)
  @Type(() => Number)
  @IsOptional()
  priceMax?: number;

  @IsInt()
  @Min(1)
  @Max(48)
  @Type(() => Number)
  @IsOptional()
  limit?: number;

  @IsInt()
  @Min(0)
  @Type(() => Number)
  @IsOptional()
  offset?: number;
}
