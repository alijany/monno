export type InstagramAccountStatus = 'connected' | 'expired' | 'revoked';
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

export interface InstagramCapability {
  status: InstagramCapabilityStatus;
  reason: InstagramCapabilityReason;
  checkedAt?: string;
}

export const instagramCapabilityTone: Record<
  InstagramCapabilityStatus,
  string
> = {
  ready: 'bg-emerald-50 text-emerald-700 ring-emerald-100',
  needs_action: 'bg-amber-50 text-amber-700 ring-amber-100',
  unable_to_check: 'bg-slate-50 text-slate-600 ring-slate-200',
};

export interface InstagramAccount {
  id: number;
  /** String, always — Instagram ids overflow JS numbers. Never parse it. */
  igUserId: string;
  username: string;
  accountType?: string;
  status: InstagramAccountStatus;
  scopes: string[];
  /** Non-empty when the connection predates a scope we now request. */
  missingScopes: string[];
  grantsVerifiedAt?: string;
  subscribedFields: string[];
  subscriptionCheckedAt?: string;
  capabilities: Record<InstagramCapabilityName, InstagramCapability>;
  connectedAt?: string;
  tokenExpiresAt?: string;
  tokenCheckedAt?: string;
  expiresInDays: number | null;
  expiringSoon: boolean;
}

export interface InstagramConnection {
  /** Whether the agency can act on Instagram right now — branch on this, not on `account`. */
  connected: boolean;
  account: InstagramAccount | null;
}

/** Outcome codes the OAuth callback appends to `?result=` when it lands back here. */
export type ConnectResult =
  | 'unavailable'
  | 'connected'
  | 'denied'
  | 'invalid_state'
  | 'account_taken'
  | 'exchange_failed';
