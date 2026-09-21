export enum EngagementCommentDirection {
  CUSTOMER = 'customer',
  BUSINESS = 'business',
}

export enum EngagementCommentSendStatus {
  RECEIVED = 'received',
  PENDING = 'pending',
  SENT = 'sent',
  FAILED = 'failed',
  UNKNOWN = 'unknown',
}

export enum EngagementCommentFilter {
  ALL = 'all',
  NEEDS_REPLY = 'needs_reply',
}

export const ENGAGEMENT_COMMENT_PAGE_SIZE = 20;
export const ENGAGEMENT_REPLY_MAX_LENGTH = 2200;
