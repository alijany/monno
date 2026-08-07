import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsNotEmptyObject,
  IsObject,
  IsOptional,
  IsString,
  Length,
  ValidateNested,
} from 'class-validator';
import { InstagramAccountEntity } from 'src/instagram/instagram-account.entity';
import { InstagramAccountStatus } from 'src/instagram/instagram.constants';
import { AgencyChannelEntity } from '../agency-channel.entity';
import {
  AgencyChannelType,
  AgencyStatus,
  WebsiteReview,
} from '../agency.constants';
import { AgencyEntity } from '../agency.entity';

/** The five manual Tier-0 checks; opt-in is derived, so it isn't asked for. */
export class Tier0Dto {
  @IsBoolean() publicHtml: boolean;
  @IsBoolean() stableUrls: boolean;
  @IsBoolean() discoverableListing: boolean;
  @IsBoolean() priceInText: boolean;
  @IsBoolean() politeCrawling: boolean;
}

/**
 * Activation and suspension only. `pending` is an initial state, not somewhere
 * an operator moves an agency back to — and a status change with no stated
 * reason is what E4-9 exists to stop, so `reason` is required rather than
 * optional as it would be on the generic agency update.
 */
export class ChangeAgencyStatusDto {
  @IsIn([AgencyStatus.ACTIVE, AgencyStatus.SUSPENDED])
  status: AgencyStatus.ACTIVE | AgencyStatus.SUSPENDED;

  @IsString()
  @Length(3, 1000, { message: 'دلیل تغییر وضعیت را بنویسید.' })
  reason: string;

  /** Only meaningful for an agency that supplied a website. Never a gate. */
  @IsOptional()
  @IsObject()
  @IsNotEmptyObject()
  @ValidateNested()
  @Type(() => Tier0Dto)
  tier0?: Tier0Dto;
}

export interface AgencyReviewWebsite {
  /** Channel id — what the crawler dashboard PATCHes to attach a crawl target. */
  id: number;
  url: string;
  crawlConsent: boolean;
  consentAt?: Date;
  linked: boolean;
  review?: WebsiteReview;
}

export interface AgencyReviewInstagram {
  username: string;
  status: InstagramAccountStatus;
  connectedAt?: Date;
}

/**
 * One row of the review queue — everything needed to decide, in one place, so
 * the operator isn't stitching three endpoints together to answer one question.
 * Admin-only, so unlike `MyAgencyResponse` it deliberately *does* carry `notes`.
 */
export interface AgencyReviewItem {
  id: number;
  name: string;
  status: AgencyStatus;
  phone?: string;
  licenseNumber?: string;
  notes?: string;
  hasOwner: boolean;
  createdAt: Date;
  statusReason?: string;
  statusChangedAt?: Date;
  statusChangedBy?: string;
  website?: AgencyReviewWebsite;
  instagram?: AgencyReviewInstagram;
}

export function toAgencyReviewItem(
  agency: AgencyEntity,
  channels: AgencyChannelEntity[],
  account: InstagramAccountEntity | null,
): AgencyReviewItem {
  const website = channels.find(
    (channel) => channel.type === AgencyChannelType.WEBSITE,
  );

  return {
    id: agency.id,
    name: agency.name,
    status: agency.status,
    phone: agency.phone,
    licenseNumber: agency.licenseNumber,
    notes: agency.notes,
    // E1 created agencies admin-side before self-signup; those have no account
    // behind them, and reviewing one means something different.
    hasOwner: !!agency.owner,
    createdAt: agency.created_at,
    statusReason: agency.statusReason,
    statusChangedAt: agency.statusChangedAt,
    // `name` is a getter that yields undefined for a user with no first/last
    // name — the bootstrap admin, for one — so an audit line falls back to the
    // phone rather than rendering blank.
    statusChangedBy: agency.statusChangedBy
      ? agency.statusChangedBy.name ?? agency.statusChangedBy.phone
      : undefined,
    website: website
      ? {
          id: website.id,
          url: website.address,
          crawlConsent: website.optIn,
          consentAt: website.consentAt,
          linked: !!website.crawlTarget,
          review: website.review,
        }
      : undefined,
    instagram: account
      ? {
          username: account.username,
          status: account.status,
          connectedAt: account.connectedAt,
        }
      : undefined,
  };
}
