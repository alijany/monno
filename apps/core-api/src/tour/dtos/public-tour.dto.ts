import { Type } from 'class-transformer';
import {
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

import { AppLocale, SUPPORTED_LOCALES } from 'src/libs/i18n/i18n.constants';

import { TourPriceBasis } from '../tour.constants';
import { TourFreshness } from '../tour.freshness';

/**
 * Browse filters for the public B2C listing (E7-1). Deliberately narrow —
 * search, compare and ranking belong to the parked B2C index (E8), not here.
 */
export class PublicToursQueryDto {
  /**
   * The language the visitor is browsing in. The listing returns only tours
   * whose free text is written in it: crawled content is never translated, so
   * a tour in the other language is left out rather than listed unreadable
   * (docs/engine/localization.md §"Crawled content"). Absent means `fa`, like
   * every other locale decision in the product.
   */
  @IsIn(SUPPORTED_LOCALES)
  @IsOptional()
  language?: AppLocale;

  @IsString()
  @MaxLength(80)
  @IsOptional()
  destination?: string;

  /**
   * Structured filters. They coexist with the free-text `destination` above
   * rather than replacing it: the hero search is free text, and tours whose
   * destination hasn't resolved must stay findable
   * (docs/engine/tour-destination-resolution.md §6).
   */
  @IsInt()
  @Type(() => Number)
  @IsOptional()
  destinationCityId?: number;

  @IsInt()
  @Type(() => Number)
  @IsOptional()
  destinationCountryId?: number;

  @IsDateString()
  @IsOptional()
  departureFrom?: string;

  @IsDateString()
  @IsOptional()
  departureTo?: string;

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

/**
 * The agency as a traveler sees it: who is selling, and how to reach them.
 * Contact is the whole point of the listing — we hand the lead to the agency.
 */
export interface PublicTourAgency {
  name: string;
  /** Primary CTA (founder decision 2026-08-04: phone first). */
  phone?: string;
  /** Secondary CTA — handle from the agency's `instagram` channel. */
  instagram?: string;
}

/** One hotel option (SKU) under a tour, as shown publicly. */
export interface PublicTourVariant {
  id: number;
  hotelName?: string;
  hotelStars?: number;
  roomBasis?: string;
  flightType?: string;
  priceAmount?: number;
  priceCurrency: string;
  /** Mixed-currency price: the "+ 149,900,000 تومان" part, in its own currency. */
  priceAddOnAmount?: number;
  priceAddOnCurrency?: string;
  priceBasis: TourPriceBasis;
  /** Cannot be booked, on any date. */
  soldOut: boolean;
}

/**
 * One date the tour can still be taken on, or the single entry of a tour that
 * announces no date.
 */
export interface PublicTourDeparture {
  id: number;
  departureDate?: string;
  returnDate?: string;
  departureDateRaw?: string;
  returnDateRaw?: string;
  /** Only when the source states a price on the departure itself. */
  priceAmount?: number;
  priceCurrency?: string;
  priceAddOnAmount?: number;
  priceAddOnCurrency?: string;
  soldOut: boolean;
  /**
   * Seats left, sent only when few are (`PUBLIC_SEATS_LEFT_MAX`): an agency's
   * full inventory is not public.
   */
  seatsLeft?: number;
}

/**
 * The public projection of a tour — an explicit whitelist, never the entity
 * (docs/engine/e7-public-site.md §2).
 *
 * Never exposed: `raw` (untouched scraped payload), `fingerprint`,
 * `externalId`, `sourceChannel`/`channel`, `sourceStatus`, and
 * the agency's `licenseNumber`, `notes`, `status` or internal id. Adding a
 * field here publishes it — that is the point of the type.
 */
/**
 * A tour's destination as a structured place, when it resolved
 * (docs/engine/tour-destination-resolution.md §6). Carries both names so the
 * PWA can render whichever the active locale needs; absent when the
 * destination is still just free text.
 */
export interface PublicTourPlace {
  cityId?: number;
  countryId?: number;
  nameEn: string;
  nameFa?: string;
}

export interface PublicTour {
  id: number;
  /**
   * Whether the tour can be booked on Monno now: it has an `open` partner
   * offer (it already passes public visibility to be here). Otherwise the
   * traveler gets only the information request and agency contacts.
   */
  bookable: boolean;
  /** This tour's page on the agency website, when the agency supplied one. */
  sourceUrl?: string;
  title?: string;
  /**
   * The language the free text below (`title`, `destination`, `origin`,
   * `hotelName`, `flightType`, `services`) is written in. A language tag about
   * published content, not source metadata — it says nothing about which
   * channel produced the tour, so it does not weaken the rule above.
   *
   * The list is already filtered to one language, so this matters only on the
   * detail endpoint, which stays language-agnostic so a shared link survives:
   * the PWA reads it to send the visitor to the locale the tour is written in.
   */
  contentLanguage: AppLocale;
  /** The source's own wording — the fallback when `place` is absent. */
  destination?: string;
  origin?: string;
  /** Resolved destination; null when unresolved, never a guess. */
  place?: PublicTourPlace;
  nights?: number;
  /** Denormalized only when the tour has exactly one hotel option (M2.5). */
  hotelName?: string;
  hotelStars?: number;
  flightType?: string;
  services?: string[];
  images?: string[];

  departureDate?: string;
  returnDate?: string;
  /** Source's own date text, kept for Jalali round-trip safety. */
  departureDateRaw?: string;
  returnDateRaw?: string;

  /** Starting price ("از قیمت"); null renders as an explicit unknown. */
  priceAmount?: number;
  /** Top of the range — absent when the tour has a single price. */
  priceToAmount?: number;
  priceCurrency: string;
  /**
   * Mixed-currency price: the starting price's second component, in
   * `priceAddOnCurrency`, and the top of the range's (same currency).
   */
  priceAddOnAmount?: number;
  priceAddOnCurrency?: string;
  priceToAddOnAmount?: number;
  priceBasis: TourPriceBasis;

  /**
   * Every upcoming date, or every hotel option, is sold out. The opposite is
   * not a promise of seats: the agency confirms them on each booking.
   */
  soldOut: boolean;
  /**
   * How current these facts are: the tour's own last observation in its
   * source and when it is due for reconfirmation, or that the agency entered
   * them. No run, job or schedule detail crosses this boundary.
   */
  freshness: TourFreshness;

  variants: PublicTourVariant[];
  /**
   * Upcoming departures, soonest first; never empty. A tour that announces no
   * date has one entry without `departureDate`.
   */
  departures: PublicTourDeparture[];
  agency: PublicTourAgency;
}

export interface PublicToursResponse {
  items: PublicTour[];
  total: number;
}

/**
 * One row of the sitemap feed — deliberately the narrowest projection in this
 * file. A sitemap needs an address, the language its single canonical URL is
 * written in, and when it last changed; nothing else about the tour belongs in
 * an index that is fetched wholesale and is public by definition.
 *
 * Kept separate from {@link PublicTour} rather than reusing the card
 * projection: an index feed that widens whenever the detail view gains a field
 * is how internal data leaks into a file crawlers download.
 */
export interface PublicTourSitemapEntry {
  id: number;
  /** The tour's single canonical locale — it has no translated equivalent. */
  contentLanguage: AppLocale;
  /** Stored update time, so `lastModified` is a fact rather than "now". */
  updatedAt: string;
}

export interface PublicTourSitemapResponse {
  items: PublicTourSitemapEntry[];
}
