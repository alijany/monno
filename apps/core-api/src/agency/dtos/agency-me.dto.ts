import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsOptional,
  IsPhoneNumber,
  IsString,
  Length,
} from 'class-validator';
import { TourPriceBasis } from 'src/tour/tour.constants';
import { AgencyChannelEntity } from '../agency-channel.entity';
import {
  AgencyChannelType,
  AgencyStatus,
  WebsiteReviewStatus,
} from '../agency.constants';
import { AgencyEntity } from '../agency.entity';
import { IsWebsiteUrl } from '../agency.website-url';

/** An emptied optional field means "not provided", never "invalid". */
export const emptyToUndefined = Transform(({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value,
);

export class UpsertMyAgencyDto {
  @IsString()
  @Length(2, 120)
  name: string;

  @IsOptional()
  @IsString()
  @IsPhoneNumber(null)
  phone?: string;

  @IsOptional()
  @IsString()
  @Length(1, 60)
  licenseNumber?: string;
}

export class SetMyWebsiteDto {
  @emptyToUndefined
  @IsWebsiteUrl()
  url: string;

  /**
   * Consent to read tours from the site. Its own field, and its own act in the
   * UI, because supplying an address is not permission to crawl it
   * (docs/product/overview.md invariant 3 — `TourSink` refuses without opt-in).
   */
  @IsOptional()
  @IsBoolean()
  crawlConsent?: boolean;
}

/**
 * Signup only, and the **address only** (E4-11) — there is no consent field
 * here, because there is no consent question here.
 *
 * Supplying an address grants reading it: that is what the field is for, and the
 * terms (§5) carry the disclosure rather than a toggle asking permission before
 * the agency has been told what reading means. The channel is created with
 * `optIn: true` and a stamped `consentAt`. Withdrawal is a real switch on the
 * website surface, via {@link SetMyWebsiteDto}, and takes effect immediately.
 */
export class CreateMyAgencyDto extends UpsertMyAgencyDto {
  @IsOptional()
  @emptyToUndefined
  @IsWebsiteUrl()
  website?: string;
}

/** The agency's answer to "do you have a website?" (E4-11). */
export class SetWebsiteDeclinedDto {
  @IsBoolean()
  declined: boolean;
}

/** How the agency's crawled prices are read when a page states no basis. */
export class SetPricingSettingsDto {
  @IsEnum(TourPriceBasis)
  defaultPriceBasis: TourPriceBasis;
}

/**
 * How new bookings arrive by default: paid at once and confirmed afterwards,
 * or quoted first. Each offered tour may override it.
 */
export class SetBookingSettingsDto {
  @IsBoolean()
  instantCheckout: boolean;
}

/** The agency's website channel, as the owning agency sees it. */
export interface MyAgencyWebsite {
  url: string;
  /** Whether we may read tours from it. False is a normal, honest state. */
  crawlConsent: boolean;
  consentAt?: Date;
  /**
   * Where our acceptance decision stands (E4-10). The *position* only — the
   * Tier-0 checklist and the operator's note stay internal: a failing check is
   * "a lead, not a dead end" (docs/discovery/agency-site-standards.md), and
   * five red crosses is not how that conversation should start.
   */
  reviewStatus: WebsiteReviewStatus;
  /**
   * Whether the site is wired into the extraction pipeline yet. Consent alone
   * doesn't list tours — a recipe still has to be written (E4-9), so this is
   * reported rather than implied.
   */
  linked: boolean;
  /**
   * When the crawler last read the site. Undefined while linked-but-never-run:
   * being wired up is not the same as having produced anything, and the panel
   * must not claim otherwise.
   */
  lastCrawledAt?: Date;
  /** Tours ingested from this channel so far — the agency's real question. */
  tourCount: number;
}

/**
 * What the owning agency may see about itself. Deliberately *not* the entity:
 * `notes` is our internal record about them (E7's whitelist rule applied to the
 * panel — docs/engine/e7-public-site.md §2).
 */
export interface MyAgencyResponse {
  id: number;
  name: string;
  status: AgencyStatus;
  phone?: string;
  licenseNumber?: string;
  /** Instagram handle recorded on connect, shown on the agency's public tour cards. */
  instagramHandle?: string;
  website?: MyAgencyWebsite;
  /**
   * The agency said it has no website (E4-11). Distinct from `website` being
   * undefined, which only means unanswered — the panel needs the two apart to
   * know whether it may stop asking.
   */
  websiteDeclined: boolean;
  defaultPriceBasis: TourPriceBasis;
  instantCheckout: boolean;
  createdAt: Date;
}

export function toMyAgencyResponse(
  agency: AgencyEntity,
  channels: AgencyChannelEntity[] = [],
  websiteTourCount = 0,
): MyAgencyResponse {
  const website = channels.find(
    (channel) => channel.type === AgencyChannelType.WEBSITE,
  );

  return {
    id: agency.id,
    name: agency.name,
    status: agency.status,
    phone: agency.phone,
    licenseNumber: agency.licenseNumber,
    instagramHandle: channels.find(
      (channel) => channel.type === AgencyChannelType.INSTAGRAM,
    )?.address,
    website: website
      ? {
          url: website.address,
          crawlConsent: website.optIn,
          consentAt: website.consentAt,
          reviewStatus: website.reviewStatus,
          linked: !!website.crawlTarget,
          lastCrawledAt: website.crawlTarget?.lastCrawledAt,
          tourCount: websiteTourCount,
        }
      : undefined,
    // A recorded site outranks the flag: `setWebsiteChannel` clears it, so the
    // two can only disagree if a channel was written by some other path.
    websiteDeclined: !website && !!agency.websiteDeclinedAt,
    defaultPriceBasis: agency.defaultPriceBasis,
    instantCheckout: agency.instantCheckout,
    createdAt: agency.created_at,
  };
}
