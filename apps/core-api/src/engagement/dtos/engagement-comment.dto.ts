import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  ENGAGEMENT_COMMENT_PAGE_SIZE,
  ENGAGEMENT_REPLY_MAX_LENGTH,
  EngagementCommentDirection,
  EngagementCommentFilter,
  EngagementCommentSendStatus,
} from '../engagement.constants';

export class ListEngagementCommentsDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  postId: number;

  @IsEnum(EngagementCommentFilter)
  filter: EngagementCommentFilter = EngagementCommentFilter.ALL;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit: number = ENGAGEMENT_COMMENT_PAGE_SIZE;
}

export class RefreshEngagementCommentsDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  postId: number;
}

export class CreatePublicReplyDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(ENGAGEMENT_REPLY_MAX_LENGTH)
  message: string;

  @IsUUID()
  requestKey: string;
}

export interface EngagementPostResponse {
  id: number;
  scheduledPostId: number;
  igMediaId: string;
  caption?: string;
  permalink?: string;
  assetUrl: string;
  publishedAt: Date;
  commentCount: number;
  needsReplyCount: number;
}

export interface EngagementPostsResponse {
  connected: boolean;
  commentsReady: boolean;
  items: EngagementPostResponse[];
}

export interface EngagementAutomationResponse {
  status: 'pending' | 'sent' | 'failed' | 'unknown';
  message?: string;
  sentAt?: Date;
}

export interface EngagementCommentResponse {
  id: number;
  igCommentId?: string;
  parentIgCommentId?: string;
  direction: EngagementCommentDirection;
  sendStatus: EngagementCommentSendStatus;
  authorUsername?: string;
  text?: string;
  commentedAt?: Date;
  sentAt?: Date;
  deleted: boolean;
  automation?: EngagementAutomationResponse;
  replies: EngagementCommentResponse[];
}

export interface EngagementCommentsResponse {
  items: EngagementCommentResponse[];
  total: number;
  page: number;
  limit: number;
}
