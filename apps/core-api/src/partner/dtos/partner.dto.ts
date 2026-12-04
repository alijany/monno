import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsNotIn,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { ManagedAccountDto } from 'src/managed-account/dtos/managed-account.dto';
import { UserEntity } from 'src/user/user.entity';
import {
  isSlugLocked,
  normalizePartnerSlug,
  NOTE_REQUIRED_STATUSES,
  PARTNER_CHANNELS_MAX,
  PARTNER_CHANNELS_MIN,
  PARTNER_SLUG_MAX,
  PARTNER_SLUG_MIN,
  PARTNER_SLUG_PATTERN,
  PartnerChannel,
  PartnerChannelType,
  PartnerStatus,
  RESERVED_PARTNER_SLUGS,
} from '../partner.constants';
import { PartnerEntity } from '../partner.entity';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

const slug = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? normalizePartnerSlug(value) : value;

export class PartnerChannelDto {
  @IsIn(Object.values(PartnerChannelType))
  type: PartnerChannelType;

  @Transform(trim)
  @IsString()
  @MaxLength(300)
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  url: string;
}

/**
 * The application. Carries no owner and no status: the owner is the session
 * user, and every application starts `pending`.
 */
export class ApplyPartnerDto {
  @Transform(slug)
  @IsString()
  @Length(PARTNER_SLUG_MIN, PARTNER_SLUG_MAX)
  @Matches(PARTNER_SLUG_PATTERN)
  @IsNotIn([...RESERVED_PARTNER_SLUGS])
  slug: string;

  @Transform(trim)
  @IsString()
  @Length(2, 80)
  displayName: string;

  /** Empty clears it. */
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(500)
  bio?: string;

  @IsArray()
  @ArrayMinSize(PARTNER_CHANNELS_MIN)
  @ArrayMaxSize(PARTNER_CHANNELS_MAX)
  @ValidateNested({ each: true })
  @Type(() => PartnerChannelDto)
  channels: PartnerChannelDto[];

  @Transform(trim)
  @IsString()
  @Length(3, 1000)
  audienceDescription: string;
}

/**
 * Staff-side creation (dashboard «افزودن همکار»): the application fields plus
 * the manager who will own the partner — an existing account or a new person.
 * Starts pending like any application; approval is its own decision.
 */
export class AdminCreatePartnerDto extends ApplyPartnerDto {
  @IsObject()
  @ValidateNested()
  @Type(() => ManagedAccountDto)
  owner: ManagedAccountDto;
}

/** The same fields, each optional; omission keeps the stored value. */
export class UpdatePartnerDto {
  @Transform(slug)
  @IsOptional()
  @IsString()
  @Length(PARTNER_SLUG_MIN, PARTNER_SLUG_MAX)
  @Matches(PARTNER_SLUG_PATTERN)
  @IsNotIn([...RESERVED_PARTNER_SLUGS])
  slug?: string;

  @Transform(trim)
  @IsOptional()
  @IsString()
  @Length(2, 80)
  displayName?: string;

  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(500)
  bio?: string;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(PARTNER_CHANNELS_MIN)
  @ArrayMaxSize(PARTNER_CHANNELS_MAX)
  @ValidateNested({ each: true })
  @Type(() => PartnerChannelDto)
  channels?: PartnerChannelDto[];

  @Transform(trim)
  @IsOptional()
  @IsString()
  @Length(3, 1000)
  audienceDescription?: string;
}

/** Machine input from a debounced field: validated, never refused for format. */
export class PartnerSlugAvailabilityQueryDto {
  @IsString()
  @MaxLength(100)
  slug: string;
}

export class PartnerListQueryDto {
  @IsOptional()
  @IsIn(Object.values(PartnerStatus))
  status?: PartnerStatus;

  /**
   * Display name, storefront slug, or the owner's name, phone or email — the
   * ways staff refer to a partner. Narrows the status counts too, so the
   * filter chips never quote numbers the list cannot show.
   */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Type(() => Number)
  offset?: number;
}

/**
 * A review decision. `pending` is never a decision. Whether the decision is
 * allowed from the current status is the service's question; this only says a
 * rejection or suspension has to carry the note the applicant will read.
 */
export class ChangePartnerStatusDto {
  @IsIn([
    PartnerStatus.APPROVED,
    PartnerStatus.REJECTED,
    PartnerStatus.SUSPENDED,
  ])
  status: PartnerStatus;

  @ValidateIf(
    (dto: ChangePartnerStatusDto) =>
      NOTE_REQUIRED_STATUSES.includes(dto.status) ||
      dto.reviewNote !== undefined,
  )
  @Transform(trim)
  @IsString()
  @Length(3, 1000)
  reviewNote?: string;
}

// --- responses ---

export interface SlugAvailabilityResponse {
  available: boolean;
  reason?: 'format' | 'reserved' | 'taken';
}

/** What the applicant sees of their own application. */
export interface MyPartnerResponse {
  id: number;
  slug: string;
  displayName: string;
  bio?: string;
  channels: PartnerChannel[];
  audienceDescription: string;
  status: PartnerStatus;
  /** Only with the decision it explains: a rejection or a suspension. */
  reviewNote?: string;
  reviewedAt?: Date;
  appliedAt: Date;
  /** True once approved — the storefront address is then permanent. */
  slugLocked: boolean;
}

export function toMyPartner(partner: PartnerEntity): MyPartnerResponse {
  const noteVisible = NOTE_REQUIRED_STATUSES.includes(partner.status);

  return {
    id: partner.id,
    slug: partner.slug,
    displayName: partner.displayName,
    bio: partner.bio,
    channels: partner.channels,
    audienceDescription: partner.audienceDescription,
    status: partner.status,
    reviewNote: noteVisible ? partner.reviewNote : undefined,
    reviewedAt: partner.reviewedAt,
    appliedAt: partner.appliedAt,
    slugLocked: isSlugLocked(partner.status),
  };
}

export interface PartnerOwnerContact {
  id: number;
  name?: string;
  /** Separately as well, so the admin edit form can prefill them. */
  firstName?: string;
  lastName?: string;
  phone?: string;
  email?: string;
}

/** One row of the admin queue: everything needed to decide, in one place. */
export interface PartnerReviewItem
  extends Omit<MyPartnerResponse, 'reviewNote'> {
  owner: PartnerOwnerContact;
  /** The latest decision's note, whatever the status. */
  reviewNote?: string;
  reviewedBy?: string;
  createdAt: Date;
}

export interface PartnerListResponse {
  items: PartnerReviewItem[];
  total: number;
  limit: number;
  offset: number;
  /** Current counts per status, for the queue filters. */
  counts: Record<PartnerStatus, number>;
}

export function toPartnerReviewItem(partner: PartnerEntity): PartnerReviewItem {
  return {
    ...toMyPartner(partner),
    owner: {
      id: partner.owner.id,
      name: partner.owner.name,
      firstName: partner.owner.firstName,
      lastName: partner.owner.lastName,
      phone: partner.owner.phone,
      email: partner.owner.email,
    },
    reviewNote: partner.reviewNote,
    reviewedBy: operatorName(partner.reviewedBy),
    createdAt: partner.created_at,
  };
}

// `name` is a getter that yields undefined for a user with no first/last name,
// so an audit line falls back to the phone rather than rendering blank.
function operatorName(user?: UserEntity) {
  return user ? user.name ?? user.phone ?? user.email : undefined;
}
