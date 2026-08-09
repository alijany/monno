import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsOptional,
  IsString,
  Length,
  Matches,
} from 'class-validator';
import { AgencyChannelEntity } from '../agency-channel.entity';
import {
  AgencyChannelType,
  AgencyStatus,
  WebsiteReviewStatus,
} from '../agency.constants';
import { AgencyEntity } from '../agency.entity';
import { IsWebsiteUrl } from '../agency.website-url';

/** Iranian landline/mobile as the agency's public contact number. */
const CONTACT_PHONE = /^0\d{9,10}$/;

/** An emptied optional field means "not provided", never "invalid". */
const emptyToUndefined = Transform(({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value,
);

export class UpsertMyAgencyDto {
  @IsString()
  @Length(2, 120, { message: 'نام آژانس باید بین ۲ تا ۱۲۰ نویسه باشد.' })
  name: string;

  @IsOptional()
  @IsString()
  @Matches(CONTACT_PHONE, {
    message: 'شماره تماس باید با ۰ شروع شود و ۱۰ یا ۱۱ رقم باشد.',
  })
  phone?: string;

  @IsOptional()
  @IsString()
  @Length(1, 60)
  licenseNumber?: string;
}

export class SetMyWebsiteDto {
  @emptyToUndefined
  @IsWebsiteUrl({
    message: 'آدرس وب‌سایت معتبر نیست. نمونهٔ درست: example.com',
  })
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
 * Signup only. The website rides along here because onboarding is the cheapest
 * moment to capture it (E4-8), and creating an agency is one deliberate act, so
 * consent isn't riding on an unrelated save. Editing later goes through
 * {@link SetMyWebsiteDto} instead — otherwise every "fix my phone number" would
 * re-affirm or withdraw crawl consent as a side effect.
 */
export class CreateMyAgencyDto extends UpsertMyAgencyDto {
  @IsOptional()
  @emptyToUndefined
  @IsWebsiteUrl({
    message: 'آدرس وب‌سایت معتبر نیست. نمونهٔ درست: example.com',
  })
  website?: string;

  @IsOptional()
  @IsBoolean()
  websiteCrawlConsent?: boolean;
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
    createdAt: agency.created_at,
  };
}
