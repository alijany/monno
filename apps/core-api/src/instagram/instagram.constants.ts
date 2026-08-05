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
  'instagram_business_manage_messages',
  'instagram_business_manage_comments',
  'instagram_business_content_publish',
  'instagram_business_manage_insights',
] as const;

/** Below this, the UI nags to reconnect — a token that dies mid-schedule is a failed publish. */
export const TOKEN_EXPIRY_WARNING_DAYS = 7;
