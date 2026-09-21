import { InstagramAccountEntity } from '../instagram-account.entity';
import {
  INSTAGRAM_CAPABILITY_REQUIREMENTS,
  INSTAGRAM_SCOPES,
  InstagramCapabilityName,
  InstagramCapabilityReason,
  InstagramCapabilityStatus,
  InstagramAccountStatus,
  InstagramSubscriptionCheckStatus,
  InstagramTokenCheckStatus,
  TOKEN_EXPIRY_WARNING_DAYS,
} from '../instagram.constants';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface InstagramAccountResponse {
  id: number;
  igUserId: string;
  username: string;
  accountType?: string;
  status: InstagramAccountStatus;
  scopes: string[];
  /** Requested scopes absent from a verified OAuth grant. Empty when grants are unknown. */
  missingScopes: string[];
  grantsVerifiedAt?: Date;
  subscribedFields: string[];
  subscriptionCheckedAt?: Date;
  capabilities: Record<InstagramCapabilityName, InstagramCapabilityResponse>;
  connectedAt?: Date;
  tokenExpiresAt?: Date;
  tokenCheckedAt?: Date;
  /** Null when unknown; negative is impossible (an elapsed token reads as EXPIRED). */
  expiresInDays: number | null;
  expiringSoon: boolean;
}

export interface InstagramCapabilityResponse {
  status: InstagramCapabilityStatus;
  reason: InstagramCapabilityReason;
  checkedAt?: Date;
}

export interface InstagramConnectionResponse {
  /** Whether the agency can act on Instagram *right now* — the only flag callers should branch on. */
  connected: boolean;
  account: InstagramAccountResponse | null;
}

/**
 * Expiry is evaluated at read time rather than by a job: a token that elapsed an
 * hour ago is expired whether or not anything has run since. The refresh job
 * (deferred to M5) will keep it from getting there in the first place.
 */
export function toInstagramAccountResponse(
  account: InstagramAccountEntity,
  now: Date = new Date(),
): InstagramAccountResponse {
  const expiresInMs = account.tokenExpiresAt
    ? account.tokenExpiresAt.getTime() - now.getTime()
    : null;

  const isExpired = expiresInMs !== null && expiresInMs <= 0;
  const status =
    account.status === InstagramAccountStatus.CONNECTED && isExpired
      ? InstagramAccountStatus.EXPIRED
      : account.status;

  const expiresInDays =
    expiresInMs === null
      ? null
      : Math.max(0, Math.floor(expiresInMs / MS_PER_DAY));

  const scopes = account.scopes ?? [];
  const grantsAreVerified = !!account.grantsVerifiedAt && !!account.grantSource;
  const capabilities = Object.fromEntries(
    (
      Object.keys(
        INSTAGRAM_CAPABILITY_REQUIREMENTS,
      ) as InstagramCapabilityName[]
    ).map((capability) => [
      capability,
      getInstagramCapability(account, capability, now),
    ]),
  ) as Record<InstagramCapabilityName, InstagramCapabilityResponse>;

  return {
    id: account.id,
    igUserId: account.igUserId,
    username: account.username,
    accountType: account.accountType,
    status,
    scopes,
    missingScopes: grantsAreVerified
      ? INSTAGRAM_SCOPES.filter((scope) => !scopes.includes(scope))
      : [],
    grantsVerifiedAt: account.grantsVerifiedAt,
    subscribedFields: account.subscribedFields ?? [],
    subscriptionCheckedAt: account.subscriptionCheckedAt,
    capabilities,
    connectedAt: account.connectedAt,
    tokenExpiresAt: account.tokenExpiresAt,
    tokenCheckedAt: account.tokenCheckedAt,
    expiresInDays,
    expiringSoon:
      status === InstagramAccountStatus.CONNECTED &&
      expiresInDays !== null &&
      expiresInDays <= TOKEN_EXPIRY_WARNING_DAYS,
  };
}

export function getInstagramCapability(
  account: InstagramAccountEntity,
  capability: InstagramCapabilityName,
  now: Date = new Date(),
): InstagramCapabilityResponse {
  const tokenExpired =
    account.status !== InstagramAccountStatus.CONNECTED ||
    !account.accessTokenEncrypted ||
    (!!account.tokenExpiresAt &&
      account.tokenExpiresAt.getTime() <= now.getTime());

  if (tokenExpired) {
    return { status: 'needs_action', reason: 'token_expired' };
  }

  if (!account.grantsVerifiedAt || !account.grantSource) {
    return { status: 'needs_action', reason: 'grant_unknown' };
  }

  if (account.tokenCheckStatus !== InstagramTokenCheckStatus.VERIFIED) {
    return {
      status: 'unable_to_check',
      reason: 'token_unavailable',
      checkedAt: account.tokenCheckedAt,
    };
  }

  const requirement = INSTAGRAM_CAPABILITY_REQUIREMENTS[capability];
  if (requirement.scopes.some((scope) => !account.scopes?.includes(scope))) {
    return {
      status: 'needs_action',
      reason: 'permission_missing',
      checkedAt: account.grantsVerifiedAt,
    };
  }

  if (!requirement.subscription) {
    return {
      status: 'ready',
      reason: 'ready',
      checkedAt: account.tokenCheckedAt ?? account.grantsVerifiedAt,
    };
  }

  if (
    account.subscriptionCheckStatus ===
    InstagramSubscriptionCheckStatus.UNAVAILABLE
  ) {
    return {
      status: 'unable_to_check',
      reason: 'subscription_unavailable',
      checkedAt: account.subscriptionCheckedAt,
    };
  }

  if (
    account.subscriptionCheckStatus !==
      InstagramSubscriptionCheckStatus.VERIFIED ||
    !account.subscribedFields?.includes(requirement.subscription)
  ) {
    return {
      status: 'needs_action',
      reason: 'subscription_missing',
      checkedAt: account.subscriptionCheckedAt,
    };
  }

  return {
    status: 'ready',
    reason: 'ready',
    checkedAt: account.subscriptionCheckedAt,
  };
}

export function toInstagramConnectionResponse(
  account: InstagramAccountEntity | null,
  now: Date = new Date(),
): InstagramConnectionResponse {
  if (!account) {
    return { connected: false, account: null };
  }

  const dto = toInstagramAccountResponse(account, now);
  return {
    connected: dto.status === InstagramAccountStatus.CONNECTED,
    account: dto,
  };
}
