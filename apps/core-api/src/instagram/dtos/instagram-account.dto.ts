import { InstagramAccountEntity } from '../instagram-account.entity';
import {
  INSTAGRAM_SCOPES,
  InstagramAccountStatus,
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
  /** Scopes we now request that this connection predates — it must reconnect to gain them. */
  missingScopes: string[];
  connectedAt?: Date;
  tokenExpiresAt?: Date;
  /** Null when unknown; negative is impossible (an elapsed token reads as EXPIRED). */
  expiresInDays: number | null;
  expiringSoon: boolean;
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

  return {
    id: account.id,
    igUserId: account.igUserId,
    username: account.username,
    accountType: account.accountType,
    status,
    scopes,
    missingScopes: INSTAGRAM_SCOPES.filter((scope) => !scopes.includes(scope)),
    connectedAt: account.connectedAt,
    tokenExpiresAt: account.tokenExpiresAt,
    expiresInDays,
    expiringSoon:
      status === InstagramAccountStatus.CONNECTED &&
      expiresInDays !== null &&
      expiresInDays <= TOKEN_EXPIRY_WARNING_DAYS,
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
