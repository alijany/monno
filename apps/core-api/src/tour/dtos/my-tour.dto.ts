import type { MyTourPartnerOffer } from 'src/partner-offer/dtos/partner-offer.dto';
import type { PartnerOfferEntity } from 'src/partner-offer/partner-offer.entity';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { AgencyChannelType, AgencyStatus } from 'src/agency/agency.constants';
import { CONVERTIBLE_CURRENCIES } from 'src/exchange-rate/exchange-rate.constants';
import {
  TourCapacityStatus,
  TourPriceBasis,
  TourSourceStatus,
} from '../tour.constants';
import { TourEntity } from '../tour.entity';
import { TourVariantEntity } from '../tour-variant.entity';
import { upcomingDepartures } from '../tour.departure';
import { TourListingBlocker, tourListingBlocker } from '../tour.visibility';
import { TourFreshness, tourFreshnessOf } from '../tour.freshness';
import { effectivePriceBasis } from '../tour.price';
import { remainingSeats } from 'src/tour-order/tour-order.constants';
import type { HeldSeats } from 'src/tour-order/tour-order.seats';
import type { CatalogHotel } from 'src/hotel/dtos/hotel-catalog.dto';
import { toCatalogHotel } from 'src/hotel/hotel-catalog.service';

/** A sanity bound on one departure's seats, not a business rule. */
export const MY_TOUR_SEATS_MAX = 10_000;

export enum MyToursView {
  ACTIVE = 'active',
  ATTENTION = 'attention',
  AVAILABLE = 'available',
  FILLED = 'filled',
  CLOSED = 'closed',
}

export enum MyToursSort {
  DEPARTURE = 'departure',
  NEWEST = 'newest',
  UPDATED = 'updated',
}

export type MyTourQualityIssue =
  | 'missing-date'
  | 'missing-price'
  | 'missing-image';

/**
 * Whether we can still find a crawled tour on the agency's own website, in the
 * three answers an agency can act on: we saw it, we missed it once and are
 * checking again, we stopped finding it. Deliberately not the raw
 * `TourSourceStatus`, a crawl job id or the failure evidence behind it — the
 * agency's question is "is my site still showing this?", not "what did the
 * crawler do?".
 */
export type MyTourSourcePresence = 'seen' | 'missing_once' | 'removed';

/**
 * The agency's own tour surface (E4-4, "تورهای من").
 *
 * Deliberately **not** derived from the admin `CreateTourDto`/`TourEntity`:
 * what an agency may set and what an agency may see are their own whitelists,
 * auditable in one file — the same reason `/agencies/me` is a different door
 * from `/agencies/:id` rather than the same one with softer guards.
 */

/** A season's worth of weekly departures, with room to spare. */
export const MAX_MANUAL_DEPARTURES = 60;

/**
 * One date the tour leaves on. The return is the panel's own arithmetic
 * (departure + the tour's nights), sent so the server stores what the agency
 * was shown rather than re-deriving it.
 */
export class MyTourDepartureDto {
  @IsDateString()
  departureDate: string;

  @IsDateString()
  @IsOptional()
  returnDate?: string;
}

/**
 * One hotel option as the agency enters it.
 *
 * No capacity field on purpose: capacity has its own endpoint on every tour, and
 * a form that could also set it would let a content edit quietly overwrite a
 * confirmation the agency made yesterday. Currency, add-on and price basis
 * are the tour's — four fields per row is the ceiling for a form used on a
 * phone.
 */
export class MyTourVariantDto {
  /**
   * The catalog hotel this option offers: an approved hotel or the agency's
   * own proposal. A new selection is saved under the catalog's display name;
   * an option that already offered this hotel keeps its saved text.
   */
  @IsInt()
  @IsOptional()
  hotelId?: number;

  /** The option's hotel text, for an option without a catalog hotel. */
  @IsString()
  @MaxLength(160)
  @IsOptional()
  hotelName?: string;

  @IsInt()
  @Min(1)
  @Max(5)
  @IsOptional()
  hotelStars?: number;

  @IsString()
  @MaxLength(80)
  @IsOptional()
  roomBasis?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  priceAmount?: number;
}

/** What an agency may set on a tour it enters by hand (E1-6). */
export class MyTourFieldsDto {
  /** This tour's own page on the agency website, not the agency homepage. */
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  @MaxLength(255)
  @IsOptional()
  sourceUrl?: string | null;

  @IsString()
  @MaxLength(200)
  @IsOptional()
  title?: string;

  @IsString()
  @MaxLength(120)
  @IsOptional()
  destination?: string;

  /**
   * Explicit structured destination from the city picker; wins over
   * {@link destination} (docs/engine/tour-destination-resolution.md §6).
   */
  @IsInt()
  @Type(() => Number)
  @IsOptional()
  destinationCityId?: number;

  @IsString()
  @MaxLength(120)
  @IsOptional()
  origin?: string;

  /** Departure city from the city picker; wins over {@link origin}. */
  @IsInt()
  @Type(() => Number)
  @IsOptional()
  originCityId?: number;

  @IsString()
  @MaxLength(160)
  @IsOptional()
  hotelName?: string;

  @IsInt()
  @Min(1)
  @Max(5)
  @IsOptional()
  hotelStars?: number;

  @IsString()
  @MaxLength(60)
  @IsOptional()
  flightType?: string;

  @IsInt()
  @Min(0)
  @Max(365)
  @IsOptional()
  nights?: number;

  /**
   * Every date the tour leaves on, as a complete set — the same rows a crawled
   * multi-date tour has (docs/engine/tour-variants-and-pricing.md §Departures).
   * Present ⇒ the upcoming dates become exactly these; past ones are left as
   * history. Omit the key to leave the dates alone; send `[]` to clear them.
   */
  @IsArray()
  @ArrayMaxSize(MAX_MANUAL_DEPARTURES)
  @ValidateNested({ each: true })
  @Type(() => MyTourDepartureDto)
  @IsOptional()
  departures?: MyTourDepartureDto[];

  @IsNumber()
  @Min(0)
  @IsOptional()
  priceAmount?: number;

  /**
   * The currency of every amount this form states — the tour's price and each
   * option's. Absent keeps the stored one (toman for a new tour).
   */
  @IsIn(CONVERTIBLE_CURRENCIES)
  @IsOptional()
  priceCurrency?: string;

  /**
   * Mixed-currency price: a second amount paid together with the main one,
   * in its own currency, shared by the tour and every option ("990 USD + 149,900,000 IRT";
   * docs/engine/tour-variants-and-pricing.md §9). Null clears it.
   */
  @IsNumber()
  @Min(1)
  @IsOptional()
  priceAddOnAmount?: number | null;

  @IsIn(CONVERTIBLE_CURRENCIES)
  @IsOptional()
  priceAddOnCurrency?: string | null;

  @IsEnum(TourPriceBasis)
  @IsOptional()
  priceBasis?: TourPriceBasis;

  @IsEnum(TourCapacityStatus)
  @IsOptional()
  capacityStatus?: TourCapacityStatus;

  /**
   * The tour's hotel options, as a complete set. Present ⇒ the tour's options
   * become exactly this (rows that vanish are deleted, rows whose hotel+room
   * pair is unchanged keep their id **and their capacity confirmation**). Omit
   * the key to leave them alone; send `[]` to clear them.
   *
   * When any of them carries a price, the tour's own price stops being a field
   * and becomes the min→max range over these (`applyTourPricing`).
   */
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MyTourVariantDto)
  @IsOptional()
  variants?: MyTourVariantDto[];
}

export class CreateMyTourDto extends MyTourFieldsDto {}

export class UpdateMyTourDto extends MyTourFieldsDto {}

/** The "پر شد / تمدید شد" flip — the one write allowed on a crawled tour. */
export class SetMyTourCapacityDto {
  @IsEnum(TourCapacityStatus)
  status: TourCapacityStatus;
}

/** Seats this departure can sell on Monno; null clears it back to unknown. */
export class SetMyTourSeatsDto {
  // Null clears; an absent key is refused rather than read as a clear.
  @ValidateIf((dto: SetMyTourSeatsDto) => dto.capacity !== null)
  @IsInt()
  @Min(0)
  @Max(MY_TOUR_SEATS_MAX)
  capacity: number | null;

  /** The date counted; absent edits the count of a tour without departures. */
  @IsOptional()
  @IsInt()
  @Min(1)
  departureId?: number;
}

/**
 * Which photo to drop. Identified by its URL rather than an index: the panel
 * holds the list it was served, and an index would delete the wrong photo if a
 * second tab added one in between.
 */
export class RemoveTourImageDto {
  @IsString()
  @MaxLength(1000)
  url: string;
}

export class MyToursQueryDto {
  @IsString()
  @MaxLength(120)
  @IsOptional()
  q?: string;

  @IsEnum(MyToursView)
  @IsOptional()
  view?: MyToursView;

  @IsEnum(MyToursSort)
  @IsOptional()
  sort?: MyToursSort;

  @IsEnum(TourCapacityStatus)
  @IsOptional()
  capacityStatus?: TourCapacityStatus;

  @IsEnum(AgencyChannelType)
  @IsOptional()
  channel?: AgencyChannelType;

  @IsInt()
  @Min(1)
  @Max(100)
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
 * One hotel option as its agency sees it. Its capacity is always theirs to
 * flip; the rest is content, so it follows {@link MyTour.canEditContent}.
 */
export interface MyTourVariant {
  id: number;
  /** The text this option was saved with, which travelers and orders show. */
  hotelName?: string;
  /** The catalog hotel it offers, when one was selected. */
  hotel?: CatalogHotel;
  hotelStars?: number;
  roomBasis?: string;
  /** This option's own stated flight; absent means none stated for it. */
  flightType?: string;
  priceAmount?: number;
  priceCurrency: string;
  /** Mixed-currency price: the "+ 149,900,000 تومان" part, in its own currency. */
  priceAddOnAmount?: number;
  priceAddOnCurrency?: string;
  /** What this option's own price covers — never borrowed from the tour. */
  priceBasis: TourPriceBasis;
  capacityStatus: TourCapacityStatus;
  capacityConfirmedAt?: string;
}

/**
 * A tour as its own agency sees it.
 *
 * Never exposed: `raw` (the untouched scraped payload), `fingerprint` and
 * `externalId` (cross-agency dedup identity), `destinationResolution*` (our
 * matching machinery — the agency should not have to debug it) and every
 * agency field, since the caller *is* the agency. Adding a field here shows it
 * to the agency; that is the point of the type.
 */
export interface MyTour {
  id: number;
  /** Where this row came from — the crawler or their own hands. */
  source: 'website' | 'manual' | 'other';
  /** Their own page, when we read it from one. */
  sourceUrl?: string;

  title?: string;
  destination?: string;
  destinationCityId?: number;
  origin?: string;
  originCityId?: number;
  hotelName?: string;
  hotelStars?: number;
  flightType?: string;
  nights?: number;
  /**
   * Services the source or the agency stated. Absent means none were stated —
   * not that none are included.
   */
  services?: string[];
  /**
   * Gallery order, cover first. Hotlinked from the agency's site on a crawled
   * tour, uploaded to our storage on a hand-entered one — the panel doesn't
   * distinguish, but only the latter may be changed (`editable`).
   */
  images: string[];

  departureDate?: string;
  returnDate?: string;
  /** The source's own date text, when we never parsed one. */
  departureDateRaw?: string;
  returnDateRaw?: string;

  priceAmount?: number;
  priceToAmount?: number;
  priceCurrency: string;
  /** Mixed-currency price; see `PublicTour`. */
  priceAddOnAmount?: number;
  priceAddOnCurrency?: string;
  priceToAddOnAmount?: number;
  priceBasis: TourPriceBasis;

  capacityStatus: TourCapacityStatus;
  capacityConfirmedAt?: string;
  /** The same answer travelers get (`tour.freshness.ts`). */
  freshness: TourFreshness;

  variants: MyTourVariant[];
  /**
   * How many dates can still be taken, on a tour with departure rows;
   * `departureDate` is the next of them. Zero for a tour without rows.
   */
  departureCount: number;
  /** Those dates, soonest first: what the edit form shows and sends back. */
  departures: { departureDate: string; returnDate?: string }[];
  /**
   * Those dates with their seat counts for Monno bookings, soonest first.
   * Empty for a tour without departures, which uses `seats`.
   */
  departureSeats: (MyTourSeats & {
    departureId: number;
    departureDate: string;
  })[];

  /**
   * Whether the agency owns this tour's **content** — its fields, its hotel
   * options and its photos. False for crawled tours, whose content the sink
   * re-derives on every run.
   *
   * There is deliberately no matching flag for capacity: capacity belongs to
   * the agency on every tour of theirs, so a flag would only invite a caller to
   * check the wrong one (docs/engine/e4-agency-shell.md §2.7).
   */
  canEditContent: boolean;
  /**
   * Whether a traveler sees this tour on monno.ir right now, and — when the
   * reason lies with the tour itself — which rule stops it. An agency that is
   * not yet active is reported once on the envelope instead, so it doesn't
   * shout from every card (`tour.visibility.ts`).
   */
  listedPublicly: boolean;
  listingBlocker?: TourListingBlocker;

  /**
   * Only on tours that came from a source we re-read. A hand-entered tour has
   * no source to go missing from, so the field is absent rather than a
   * permanent "seen" that means nothing.
   */
  sourcePresence?: MyTourSourcePresence;

  /** Concrete gaps the agency can fix before a traveler encounters them. */
  qualityIssues: MyTourQualityIssue[];

  /**
   * The tour's offer to sales partners (E10-2), or null when it was never
   * opened. Whether partners can see it is `open` plus `listedPublicly` and a
   * known toman price — the card derives that rather than a second flag.
   */
  partnerOffer: MyTourPartnerOffer | null;

  /**
   * The agency's seat count for Monno bookings (E10-7): `capacity` null is
   * unknown; `remaining` is capacity less the seats orders hold, floored at
   * zero, and null with it.
   */
  seats: MyTourSeats;

  updatedAt: string;
}

export interface MyTourSeats {
  capacity: number | null;
  held: number;
  remaining: number | null;
}

/** Always 200: "no agency yet" is an ordinary setup state, not an error. */
export interface MyToursResponse {
  agencyStatus: AgencyStatus | null;
  items: MyTour[];
  total: number;
}

export function toMyTour(
  tour: TourEntity,
  agencyActive: boolean,
  partnerOffer?: PartnerOfferEntity | null,
  held?: HeldSeats,
): MyTour {
  const blocker = tourListingBlocker(tour);
  const qualityIssues: MyTourQualityIssue[] = [];
  if (!tour.departureDate && !tour.departureDateRaw) {
    qualityIssues.push('missing-date');
  }
  if (tour.priceAmount == null) qualityIssues.push('missing-price');
  if (!(tour.images?.length ?? 0)) qualityIssues.push('missing-image');

  const departures = upcomingDepartures(tour.departures.getItems());
  const seats = (capacity: number | null | undefined, heldSeats = 0) => ({
    capacity: capacity ?? null,
    held: heldSeats,
    remaining: remainingSeats(capacity, heldSeats),
  });

  return {
    id: tour.id,
    source: toSource(tour.channel),
    sourceUrl: tour.sourceUrl ?? undefined,

    title: tour.title,
    destination: tour.destination,
    destinationCityId: tour.destinationCity?.id,
    origin: tour.origin,
    originCityId: tour.originCity?.id,
    hotelName: tour.hotelName,
    hotelStars: tour.hotelStars,
    flightType: tour.flightType,
    nights: tour.nights,
    services: tour.services?.length ? tour.services : undefined,
    images: tour.images ?? [],

    departureDate: tour.departureDate?.toISOString(),
    returnDate: tour.returnDate?.toISOString(),
    departureDateRaw: tour.departureDateRaw,
    returnDateRaw: tour.returnDateRaw,

    priceAmount: tour.priceAmount,
    priceToAmount: tour.priceToAmount,
    priceCurrency: tour.priceCurrency,
    priceAddOnAmount: tour.priceAddOnAmount ?? undefined,
    priceAddOnCurrency: tour.priceAddOnCurrency ?? undefined,
    priceToAddOnAmount: tour.priceToAddOnAmount ?? undefined,
    priceBasis: effectivePriceBasis(tour, tour),

    capacityStatus: tour.capacityStatus,
    capacityConfirmedAt: tour.capacityConfirmedAt?.toISOString(),
    freshness: tourFreshnessOf(tour),

    variants: tour.variants
      .getItems()
      .filter((variant) => variant.sourceStatus === TourSourceStatus.ACTIVE)
      .map((variant) => toMyTourVariant(variant, tour)),
    departureCount: departures.length,
    departures: departures.map((departure) => ({
      departureDate: departure.departureDate.toISOString(),
      returnDate: departure.returnDate?.toISOString(),
    })),
    departureSeats: departures.map((departure) => ({
      departureId: departure.id,
      departureDate: departure.departureDate.toISOString(),
      ...seats(departure.seatCapacity, held?.byDeparture.get(departure.id)),
    })),

    canEditContent: isAgencyOwned(tour),
    listedPublicly: agencyActive && blocker === null,
    listingBlocker: blocker ?? undefined,
    sourcePresence: isAgencyOwned(tour) ? undefined : toSourcePresence(tour),
    qualityIssues,
    seats: seats(tour.seatCapacity, held?.byTour.get(tour.id)),
    partnerOffer: partnerOffer
      ? {
          status: partnerOffer.status,
          commissionBasisPoints: partnerOffer.commissionBasisPoints,
        }
      : null,

    updatedAt: tour.updated_at.toISOString(),
  };
}

/**
 * Only hand-entered tours are the agency's to edit. Everything else is derived
 * from a source the crawl re-reads, so an edit would live until the next run
 * and then vanish.
 */
export function isAgencyOwned(tour: TourEntity): boolean {
  return tour.channel === AgencyChannelType.MANUAL;
}

function toSourcePresence(tour: TourEntity): MyTourSourcePresence {
  if (tour.sourceStatus === TourSourceStatus.REMOVED) return 'removed';
  if (tour.sourceStatus === TourSourceStatus.CANDIDATE_REMOVED) {
    return 'missing_once';
  }
  return 'seen';
}

function toSource(channel: AgencyChannelType): MyTour['source'] {
  if (channel === AgencyChannelType.WEBSITE) return 'website';
  if (channel === AgencyChannelType.MANUAL) return 'manual';
  return 'other';
}

function toMyTourVariant(
  variant: TourVariantEntity,
  tour: TourEntity,
): MyTourVariant {
  return {
    id: variant.id,
    hotelName: variant.hotelName,
    hotel: variant.hotel ? toCatalogHotel(variant.hotel) : undefined,
    hotelStars: variant.hotelStars,
    roomBasis: variant.roomBasis,
    flightType: variant.flightType,
    priceAmount: variant.priceAmount,
    priceCurrency: variant.priceCurrency,
    priceAddOnAmount: variant.priceAddOnAmount ?? undefined,
    priceAddOnCurrency: variant.priceAddOnCurrency ?? undefined,
    priceBasis: effectivePriceBasis(variant, tour),
    capacityStatus: variant.capacityStatus,
    capacityConfirmedAt: variant.capacityConfirmedAt?.toISOString(),
  };
}
