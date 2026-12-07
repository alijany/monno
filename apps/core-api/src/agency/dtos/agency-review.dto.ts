import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsNotEmptyObject,
  IsObject,
  IsOptional,
  IsString,
  Length,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { InstagramAccountEntity } from 'src/instagram/instagram-account.entity';
import { AppLocale, SUPPORTED_LOCALES } from 'src/libs/i18n/i18n.constants';
import { InstagramAccountStatus } from 'src/instagram/instagram.constants';
import { TourPriceBasis } from 'src/tour/tour.constants';
import { UserEntity } from 'src/user/user.entity';
import { AgencyChannelEntity } from '../agency-channel.entity';
import {
  AgencyChannelType,
  AgencyStatus,
  WebsiteReview,
  WebsiteReviewStatus,
} from '../agency.constants';
import { AgencyEntity } from '../agency.entity';
import { ManagedAccountResponse } from 'src/managed-account/dtos/managed-account.dto';
import { AgencyMemberResponse } from './agency-member.dto';
import { AgencyTourCounts, AgencyWebsiteSync } from './agency-overview.dto';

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
 *
 * Tier-0 used to ride along here. It doesn't any more (E4-10): the website
 * decision is about an address and outlives any single activation, so it has
 * its own door in {@link ReviewWebsiteDto}.
 */
export class ChangeAgencyStatusDto {
  @IsIn([AgencyStatus.ACTIVE, AgencyStatus.SUSPENDED])
  status: AgencyStatus.ACTIVE | AgencyStatus.SUSPENDED;

  @IsString()
  @Length(3, 1000)
  reason: string;
}

/**
 * The operator's acceptance decision on one website channel (E4-10). Pending
 * is an inbox position, never a decision, so it can't be submitted.
 */
export class ReviewWebsiteDto {
  @IsIn([WebsiteReviewStatus.APPROVED, WebsiteReviewStatus.REJECTED])
  decision: WebsiteReviewStatus.APPROVED | WebsiteReviewStatus.REJECTED;

  /**
   * Required to approve, optional to reject. Approving asserts "I opened the
   * site and looked at these five things", and that assertion can't be made
   * without answering them — while a rejection is usually for a reason outside
   * the five (parked domain, wrong business), where demanding five ticks would
   * be theatre. A *failing* check still never blocks the decision: §2.5's rule
   * is that Tier-0 is evidence, and the operator decides.
   */
  @ValidateIf(
    (dto: ReviewWebsiteDto) => dto.decision === WebsiteReviewStatus.APPROVED,
  )
  @IsObject()
  @IsNotEmptyObject()
  @ValidateNested()
  @Type(() => Tier0Dto)
  tier0?: Tier0Dto;

  /**
   * Required to reject — a rejection is the decision an agency may one day ask
   * about, and "why?" having no answer is what E4-9 exists to stop. Optional on
   * approval, but validated whenever it is sent.
   */
  @ValidateIf(
    (dto: ReviewWebsiteDto) =>
      dto.decision === WebsiteReviewStatus.REJECTED || dto.note !== undefined,
  )
  @IsString()
  @Length(3, 1000)
  note?: string;

  /**
   * The language this site publishes in. Optional: an operator who says
   * nothing leaves the channel's current answer alone, so a decision recorded
   * from a client that never asked cannot silently relabel a site's tours.
   */
  @IsIn([...SUPPORTED_LOCALES])
  @IsOptional()
  contentLanguage?: AppLocale;
}

export interface AgencyReviewWebsite {
  /** Channel id — what the crawler dashboard PATCHes to attach a crawl target. */
  id: number;
  url: string;
  crawlConsent: boolean;
  consentAt?: Date;
  /** What language the site publishes in — drives public-listing display. */
  contentLanguage: AppLocale;
  linked: boolean;
  review?: WebsiteReview;
  reviewStatus: WebsiteReviewStatus;
  reviewedAt?: Date;
  /** Absent on back-filled rows, and on every row never decided on. */
  reviewedBy?: string;
  reviewNote?: string;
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
  /** Name-or-phone of the account that owns it, when one does. */
  owner?: string;
  createdAt: Date;
  statusReason?: string;
  statusChangedAt?: Date;
  statusChangedBy?: string;
  defaultPriceBasis: TourPriceBasis;
  instantCheckout: boolean;
  website?: AgencyReviewWebsite;
  instagram?: AgencyReviewInstagram;
}

/**
 * One agency as the admin detail page reads it. `agency` is the queue's own row,
 * so both decisions work on it unchanged and their responses can replace it in
 * place; the rest answers "who is behind this, and what does it hold?" — the
 * questions an operator used to answer from three other screens.
 *
 * `tours` and `websiteSync` are the same read model the agency sees on its own
 * dashboard, so staff and agency never quote each other different numbers.
 */
export interface AgencyAdminDetailResponse {
  agency: AgencyReviewItem;
  /** The manager's account, for the edit form; absent when nobody owns it. */
  ownerAccount?: ManagedAccountResponse;
  /**
   * The manager is a staff account — staff onboarded the agency under their
   * own sign-in. Its contact details are not editable; the agency is handed
   * over by changing the manager.
   */
  ownerIsStaff: boolean;
  /** When the agency told us it has no website (E4-11); absent = never asked. */
  websiteDeclinedAt?: Date;
  /** Everyone attached, pending invitations included. */
  members: AgencyMemberResponse[];
  tours: AgencyTourCounts;
  websiteSync: AgencyWebsiteSync | null;
}

export function toAgencyReviewItem(
  agency: AgencyEntity,
  channels: AgencyChannelEntity[],
  account: InstagramAccountEntity | null,
  owner: UserEntity | null,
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
    defaultPriceBasis: agency.defaultPriceBasis,
    instantCheckout: agency.instantCheckout,
    // E1 created agencies admin-side before self-signup; those have no account
    // behind them, and reviewing one means something different. Read from the
    // owning membership row now — the `owner` FK is gone.
    hasOwner: !!owner,
    // Same fallback as `statusChangedBy` below: `name` is a getter that yields
    // undefined for a user with no first/last name.
    owner: owner ? owner.name ?? owner.phone : undefined,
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
          contentLanguage: website.contentLanguage,
          linked: !!website.crawlTarget,
          review: website.review,
          reviewStatus: website.reviewStatus,
          reviewedAt: website.reviewedAt,
          // Same fallback as `statusChangedBy`: `name` is a getter that yields
          // undefined for a user with no first/last name.
          reviewedBy: website.reviewedBy
            ? website.reviewedBy.name ?? website.reviewedBy.phone
            : undefined,
          reviewNote: website.reviewNote,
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
