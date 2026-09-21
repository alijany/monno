import { InstagramAccountEntity } from '../instagram-account.entity';
import {
  INSTAGRAM_SCOPES,
  InstagramAccountStatus,
  InstagramGrantSource,
  InstagramSubscriptionCheckStatus,
  InstagramTokenCheckStatus,
} from '../instagram.constants';
import {
  getInstagramCapability,
  toInstagramAccountResponse,
} from './instagram-account.dto';

const NOW = new Date('2026-09-19T12:00:00.000Z');

function account(
  overrides: Partial<InstagramAccountEntity> = {},
): InstagramAccountEntity {
  return Object.assign(new InstagramAccountEntity(), {
    id: 1,
    igUserId: '17841444116876098',
    username: 'veravoy_com',
    accessTokenEncrypted: 'encrypted',
    tokenExpiresAt: new Date('2026-11-01T00:00:00.000Z'),
    tokenCheckStatus: InstagramTokenCheckStatus.VERIFIED,
    tokenCheckedAt: NOW,
    scopes: [...INSTAGRAM_SCOPES],
    grantSource: InstagramGrantSource.OAUTH_TOKEN_RESPONSE,
    grantsVerifiedAt: NOW,
    subscribedFields: ['comments', 'messages'],
    subscriptionCheckStatus: InstagramSubscriptionCheckStatus.VERIFIED,
    subscriptionCheckedAt: NOW,
    status: InstagramAccountStatus.CONNECTED,
    ...overrides,
  });
}

describe('Instagram capability projection', () => {
  it('never treats legacy assumed scopes as verified grants', () => {
    const legacy = account({
      grantSource: undefined,
      grantsVerifiedAt: undefined,
    });

    expect(getInstagramCapability(legacy, 'publishing', NOW)).toEqual({
      status: 'needs_action',
      reason: 'grant_unknown',
    });
    expect(toInstagramAccountResponse(legacy, NOW).missingScopes).toEqual([]);
  });

  it('keeps publishing ready when only the comments grant is absent', () => {
    const partial = account({
      scopes: INSTAGRAM_SCOPES.filter(
        (scope) => scope !== 'instagram_business_manage_comments',
      ),
    });

    expect(getInstagramCapability(partial, 'publishing', NOW).status).toBe(
      'ready',
    );
    expect(getInstagramCapability(partial, 'comments', NOW).reason).toBe(
      'permission_missing',
    );
    expect(getInstagramCapability(partial, 'messages', NOW).status).toBe(
      'ready',
    );
  });

  it('reports a missing comments subscription without disabling messages or publishing', () => {
    const messagesOnly = account({ subscribedFields: ['messages'] });

    expect(getInstagramCapability(messagesOnly, 'comments', NOW).reason).toBe(
      'subscription_missing',
    );
    expect(getInstagramCapability(messagesOnly, 'messages', NOW).status).toBe(
      'ready',
    );
    expect(getInstagramCapability(messagesOnly, 'publishing', NOW).status).toBe(
      'ready',
    );
  });

  it('keeps publishing ready through a subscription read-back outage', () => {
    const outage = account({
      subscriptionCheckStatus: InstagramSubscriptionCheckStatus.UNAVAILABLE,
    });

    expect(getInstagramCapability(outage, 'publishing', NOW).status).toBe(
      'ready',
    );
    expect(getInstagramCapability(outage, 'comments', NOW).status).toBe(
      'unable_to_check',
    );
    expect(getInstagramCapability(outage, 'messages', NOW).status).toBe(
      'unable_to_check',
    );
  });

  it('marks every capability unknown when token identity cannot be checked', () => {
    const outage = account({
      tokenCheckStatus: InstagramTokenCheckStatus.UNAVAILABLE,
    });

    for (const capability of ['publishing', 'comments', 'messages'] as const) {
      expect(getInstagramCapability(outage, capability, NOW)).toMatchObject({
        status: 'unable_to_check',
        reason: 'token_unavailable',
      });
    }
  });

  it('expires every capability from time even before a background job runs', () => {
    const expired = account({ tokenExpiresAt: new Date(NOW.getTime() - 1) });
    const response = toInstagramAccountResponse(expired, NOW);

    expect(response.status).toBe(InstagramAccountStatus.EXPIRED);
    expect(response.capabilities.publishing.reason).toBe('token_expired');
    expect(response.capabilities.comments.reason).toBe('token_expired');
    expect(response.capabilities.messages.reason).toBe('token_expired');
  });

  it('reports all three capabilities ready only with verified grants and subscriptions', () => {
    const capabilities = toInstagramAccountResponse(
      account(),
      NOW,
    ).capabilities;

    expect(capabilities).toEqual({
      publishing: { status: 'ready', reason: 'ready', checkedAt: NOW },
      comments: { status: 'ready', reason: 'ready', checkedAt: NOW },
      messages: { status: 'ready', reason: 'ready', checkedAt: NOW },
    });
  });
});
