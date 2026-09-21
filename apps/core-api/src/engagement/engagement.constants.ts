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

// --- direct messages (E2-M1/M2) --------------------------------------------

export enum EngagementMessageDirection {
  CUSTOMER = 'customer',
  BUSINESS = 'business',
}

export enum EngagementMessageSendStatus {
  RECEIVED = 'received',
  PENDING = 'pending',
  SENT = 'sent',
  FAILED = 'failed',
  UNKNOWN = 'unknown',
}

/** `unsupported` is an explicit placeholder for an attachment-only event. */
export enum EngagementMessageKind {
  TEXT = 'text',
  UNSUPPORTED = 'unsupported',
}

export enum EngagementConversationFilter {
  ALL = 'all',
  NEEDS_REPLY = 'needs_reply',
  AWAITING_CUSTOMER = 'awaiting_customer',
}

/** Why the response window is closed, for the composer's disabled-with-reason text. */
export type EngagementWindowReason =
  | 'no_inbound'
  | 'expired'
  | 'account_unavailable';

export const ENGAGEMENT_CONVERSATION_PAGE_SIZE = 20;
export const ENGAGEMENT_MESSAGE_PAGE_SIZE = 30;

/** Instagram truncates long DMs; keep the composer under that rather than at it. */
export const ENGAGEMENT_MESSAGE_MAX_LENGTH = 1000;

/** Bull queue that ingests one non-comment webhook messaging event. */
export const INSTAGRAM_MESSAGE_QUEUE = 'instagram-message';

/**
 * M2's ordinary response window: 24 hours from the customer's own latest
 * verified message — never from webhook receipt or notification time
 * (engine doc §"Webhook ingestion and response-window decisions").
 */
export const RESPONSE_WINDOW_MS = 24 * 60 * 60 * 1000;
