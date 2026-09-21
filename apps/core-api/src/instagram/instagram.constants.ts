export enum InstagramAccountStatus {
  /** Token held and believed valid. */
  CONNECTED = 'connected',
  /** Long-lived token passed its expiry; the agency must reconnect. */
  EXPIRED = 'expired',
  /** Disconnected from our panel, or the grant was withdrawn on Meta's side. */
  REVOKED = 'revoked',
}

/**
 * Scopes requested at business login. Kept here (not in the controller) because
 * the stored `scopes` column is compared against this list to detect an account
 * connected before a scope was added — such an account must reconnect before
 * the dependent feature works. Source: docs/engine/e2-engagement-agent.md §2.
 */
export const INSTAGRAM_SCOPES = [
  'instagram_business_basic',
  'instagram_business_content_publish',
  'instagram_business_manage_comments',
  'instagram_business_manage_messages',
] as const;

export type InstagramScope = (typeof INSTAGRAM_SCOPES)[number];

export const INSTAGRAM_SUBSCRIPTION_FIELDS = ['comments', 'messages'] as const;
export type InstagramSubscriptionField =
  (typeof INSTAGRAM_SUBSCRIPTION_FIELDS)[number];

export enum InstagramGrantSource {
  OAUTH_TOKEN_RESPONSE = 'oauth_token_response',
}

export enum InstagramSubscriptionCheckStatus {
  VERIFIED = 'verified',
  UNAVAILABLE = 'unavailable',
}

export enum InstagramTokenCheckStatus {
  VERIFIED = 'verified',
  UNAVAILABLE = 'unavailable',
}

export type InstagramCapabilityName = 'publishing' | 'comments' | 'messages';

export type InstagramCapabilityStatus =
  | 'ready'
  | 'needs_action'
  | 'unable_to_check';

export type InstagramCapabilityReason =
  | 'ready'
  | 'token_expired'
  | 'token_unavailable'
  | 'grant_unknown'
  | 'permission_missing'
  | 'subscription_missing'
  | 'subscription_unavailable';

export const INSTAGRAM_CAPABILITY_REQUIREMENTS: Record<
  InstagramCapabilityName,
  {
    scopes: readonly InstagramScope[];
    subscription?: InstagramSubscriptionField;
  }
> = {
  publishing: {
    scopes: ['instagram_business_basic', 'instagram_business_content_publish'],
  },
  comments: {
    scopes: ['instagram_business_basic', 'instagram_business_manage_comments'],
    subscription: 'comments',
  },
  messages: {
    scopes: ['instagram_business_basic', 'instagram_business_manage_messages'],
    subscription: 'messages',
  },
};

/** Below this, the UI nags to reconnect — a token that dies mid-schedule is a failed publish. */
export const TOKEN_EXPIRY_WARNING_DAYS = 7;

/**
 * One incoming comment, normalised out of a webhook batch.
 *
 * Declared here, in the module that produces it, so `src/publishing/` can
 * consume the queue without `src/instagram/` ever having to import back — the
 * dependency runs one way (engine doc §4: this module is the only code that
 * talks to Meta, and it does not know what the rest of the app does with what
 * it hears).
 *
 * Every id is a `string`: Instagram ids exceed `Number.MAX_SAFE_INTEGER`
 * (`docs/e2-state.md`).
 */
export interface InstagramCommentEvent {
  /** The account the media belongs to — `entry.id` in the payload. */
  igUserId: string;
  igCommentId: string;
  igMediaId: string;
  text: string;
  /** IGSID of the commenter. Absent on malformed or partial payloads. */
  commenterId?: string;
  commenterUsername?: string;
}
