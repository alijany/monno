import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { InstagramAccountEntity } from 'src/instagram/instagram-account.entity';
import {
  AUTO_REPLY_KEYWORD_MAX_LENGTH,
  AUTO_REPLY_MESSAGE_MAX_LENGTH,
  CAPTION_MAX_LENGTH,
  PUBLISH_DAILY_CAP,
  PublishFailureReason,
  ScheduledPostStatus,
} from '../publishing.constants';
import { ScheduledPostEntity } from '../scheduled-post.entity';

/**
 * Compose arrives as multipart (the image rides along), so every scalar reaches
 * us as a string. These transforms are what makes `"true"` a boolean and `"12"`
 * a number — without them the flags silently read as truthy strings.
 */
const toBoolean = Transform(({ value }: { value: unknown }) => {
  if (typeof value === 'boolean') return value;
  if (value === 'true') return true;
  if (value === 'false') return false;
  return value;
});

const emptyToUndefined = Transform(({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value,
);

export class CreateScheduledPostDto {
  @IsOptional()
  @emptyToUndefined
  @IsString()
  @MaxLength(CAPTION_MAX_LENGTH, {
    message: `متن پست نمی‌تواند بیشتر از ${CAPTION_MAX_LENGTH} نویسه باشد.`,
  })
  caption?: string;

  /**
   * UTC instant, produced by the panel from a Tehran-time picker. Optional only
   * because {@link publishNow} supplies its own.
   */
  @IsOptional()
  @emptyToUndefined
  @IsISO8601({}, { message: 'زمان انتشار معتبر نیست.' })
  scheduledAt?: string;

  /**
   * Publish immediately instead of waiting for a slot. Same code path as a
   * scheduled post — it just skips the wait — so the demo and the real thing
   * cannot drift apart.
   */
  @IsOptional()
  @toBoolean
  @IsBoolean()
  publishNow?: boolean;

  /**
   * Optional tour link. Free-form posts are first-class (founder, 2026-08-04);
   * linking is what carries the media→tour mapping into `PublishedMedia`.
   */
  @IsOptional()
  @emptyToUndefined
  @Type(() => Number)
  @IsInt()
  @Min(1)
  tourId?: number;

  @IsOptional()
  @toBoolean
  @IsBoolean()
  autoReplyEnabled?: boolean;

  @IsOptional()
  @emptyToUndefined
  @IsString()
  @MaxLength(AUTO_REPLY_KEYWORD_MAX_LENGTH, {
    message: `کلیدواژه نمی‌تواند بیشتر از ${AUTO_REPLY_KEYWORD_MAX_LENGTH} نویسه باشد.`,
  })
  autoReplyKeyword?: string;

  @IsOptional()
  @emptyToUndefined
  @IsString()
  @MaxLength(AUTO_REPLY_MESSAGE_MAX_LENGTH, {
    message: `متن پیام خودکار نمی‌تواند بیشتر از ${AUTO_REPLY_MESSAGE_MAX_LENGTH} نویسه باشد.`,
  })
  autoReplyMessage?: string;
}

/**
 * Editing a planned post.
 *
 * Caption and slot are only editable before it goes out; the auto-reply is
 * editable for as long as the post is live, which is the whole point of it
 * living on our side rather than in the caption — see
 * `PublishingService.updateForAgency`.
 */
export class UpdateScheduledPostDto {
  @IsOptional()
  @IsString()
  @MaxLength(CAPTION_MAX_LENGTH, {
    message: `متن پست نمی‌تواند بیشتر از ${CAPTION_MAX_LENGTH} نویسه باشد.`,
  })
  caption?: string;

  @IsOptional()
  @emptyToUndefined
  @IsISO8601({}, { message: 'زمان انتشار معتبر نیست.' })
  scheduledAt?: string;

  @IsOptional()
  @IsBoolean()
  autoReplyEnabled?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(AUTO_REPLY_KEYWORD_MAX_LENGTH, {
    message: `کلیدواژه نمی‌تواند بیشتر از ${AUTO_REPLY_KEYWORD_MAX_LENGTH} نویسه باشد.`,
  })
  autoReplyKeyword?: string;

  @IsOptional()
  @IsString()
  @MaxLength(AUTO_REPLY_MESSAGE_MAX_LENGTH, {
    message: `متن پیام خودکار نمی‌تواند بیشتر از ${AUTO_REPLY_MESSAGE_MAX_LENGTH} نویسه باشد.`,
  })
  autoReplyMessage?: string;
}

/** Calendar window. Both ends optional — the panel always sends a month. */
export class ListScheduledPostsDto {
  @IsOptional()
  @emptyToUndefined
  @IsISO8601({}, { message: 'بازهٔ زمانی معتبر نیست.' })
  from?: string;

  @IsOptional()
  @emptyToUndefined
  @IsISO8601({}, { message: 'بازهٔ زمانی معتبر نیست.' })
  to?: string;
}

export interface ScheduledPostResponse {
  id: number;
  caption?: string;
  assetUrl: string;
  /** UTC; the panel renders it in Tehran time. */
  scheduledAt: Date;
  status: ScheduledPostStatus;
  attemptCount: number;
  igMediaId?: string;
  permalink?: string;
  publishedAt?: Date;
  failureReason?: PublishFailureReason;
  /** Meta's own words, token-scrubbed. Shown as technical detail, not as copy. */
  failureDetail?: string;
  failedAt?: Date;
  tourId?: number;
  autoReplyEnabled: boolean;
  autoReplyKeyword?: string;
  autoReplyMessage?: string;
  /** Replies actually delivered — counted from rows, so it cannot overstate. */
  autoReplySentCount: number;
  createdAt: Date;
}

/**
 * What the planner reports about the connection itself. The panel needs this to
 * tell the difference between "you have nothing planned" and "you cannot plan
 * anything yet", and to warn before a post is scheduled past the point where
 * the stored token dies (there is no refresh job yet — E4-1 deferred it).
 */
export interface PlannerAccountResponse {
  connected: boolean;
  username?: string;
  tokenExpiresAt?: Date;
}

export interface PlannerQuotaResponse {
  /** Posts we published on this account in the trailing 24h. */
  used: number;
  cap: number;
}

export interface PlannerBoardResponse {
  account: PlannerAccountResponse;
  quota: PlannerQuotaResponse;
  posts: ScheduledPostResponse[];
}

export function toScheduledPostResponse(
  post: ScheduledPostEntity,
  autoReplySentCount = 0,
): ScheduledPostResponse {
  return {
    id: post.id,
    caption: post.caption,
    assetUrl: post.assetUrl,
    scheduledAt: post.scheduledAt,
    status: post.status,
    attemptCount: post.attemptCount,
    igMediaId: post.igMediaId,
    permalink: post.permalink,
    publishedAt: post.publishedAt,
    failureReason: post.failureReason,
    failureDetail: post.failureDetail,
    failedAt: post.failedAt,
    // `tour` is a reference; read the id without forcing a load.
    tourId: post.tour?.id,
    autoReplyEnabled: post.autoReplyEnabled,
    autoReplyKeyword: post.autoReplyKeyword,
    autoReplyMessage: post.autoReplyMessage,
    autoReplySentCount,
    createdAt: post.created_at,
  };
}

export function toPlannerAccountResponse(
  account: InstagramAccountEntity | null,
): PlannerAccountResponse {
  if (!account) return { connected: false };

  return {
    connected: true,
    username: account.username,
    tokenExpiresAt: account.tokenExpiresAt,
  };
}

export function toPlannerQuotaResponse(used: number): PlannerQuotaResponse {
  return { used, cap: PUBLISH_DAILY_CAP };
}
