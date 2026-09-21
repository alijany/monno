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
  ENGAGEMENT_CONVERSATION_PAGE_SIZE,
  ENGAGEMENT_MESSAGE_MAX_LENGTH,
  ENGAGEMENT_MESSAGE_PAGE_SIZE,
  EngagementConversationFilter,
  EngagementMessageDirection,
  EngagementMessageKind,
  EngagementMessageSendStatus,
  EngagementWindowReason,
} from '../engagement.constants';

export class ListEngagementConversationsDto {
  @IsEnum(EngagementConversationFilter)
  filter: EngagementConversationFilter = EngagementConversationFilter.ALL;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit: number = ENGAGEMENT_CONVERSATION_PAGE_SIZE;
}

export class ListEngagementMessagesDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = ENGAGEMENT_MESSAGE_PAGE_SIZE;
}

export class SendEngagementMessageDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(ENGAGEMENT_MESSAGE_MAX_LENGTH)
  message: string;

  @IsUUID()
  requestKey: string;
}

export interface EngagementWindowResponse {
  eligible: boolean;
  reason?: EngagementWindowReason;
  expiresAt?: Date;
}

export interface EngagementConversationSourceResponse {
  igMediaId: string;
  scheduledPostId?: number;
  caption?: string;
  permalink?: string;
}

export interface EngagementConversationResponse {
  id: number;
  needsReply: boolean;
  lastMessageAt?: Date;
  lastMessagePreview?: string;
  lastMessageDirection?: EngagementMessageDirection;
  lastMessageKind?: EngagementMessageKind;
  window: EngagementWindowResponse;
  source?: EngagementConversationSourceResponse;
}

export interface EngagementConversationsResponse {
  connected: boolean;
  messagesReady: boolean;
  items: EngagementConversationResponse[];
  total: number;
  page: number;
  limit: number;
}

export interface EngagementMessageResponse {
  id: number;
  direction: EngagementMessageDirection;
  kind: EngagementMessageKind;
  sendStatus: EngagementMessageSendStatus;
  text?: string;
  sourceTimestamp?: Date;
  sentAt?: Date;
}

export interface EngagementMessagesResponse {
  conversation: EngagementConversationResponse;
  items: EngagementMessageResponse[];
  total: number;
  page: number;
  limit: number;
}
