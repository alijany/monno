import { InstagramAccountEntity } from './instagram-account.entity';
import { InstagramAccountService } from './instagram.account.service';
import {
  INSTAGRAM_SCOPES,
  InstagramAccountStatus,
  InstagramGrantSource,
  InstagramSubscriptionCheckStatus,
  InstagramTokenCheckStatus,
} from './instagram.constants';

function account(
  overrides: Partial<InstagramAccountEntity> = {},
): InstagramAccountEntity {
  return Object.assign(new InstagramAccountEntity(), {
    accessTokenEncrypted: 'ciphertext',
    status: InstagramAccountStatus.CONNECTED,
    tokenExpiresAt: new Date(Date.now() + 60_000),
    tokenCheckStatus: InstagramTokenCheckStatus.VERIFIED,
    tokenCheckedAt: new Date(),
    scopes: [...INSTAGRAM_SCOPES],
    grantSource: InstagramGrantSource.OAUTH_TOKEN_RESPONSE,
    grantsVerifiedAt: new Date(),
    subscribedFields: ['comments', 'messages'],
    subscriptionCheckStatus: InstagramSubscriptionCheckStatus.VERIFIED,
    subscriptionCheckedAt: new Date(),
    ...overrides,
  });
}

describe('InstagramAccountService capability guards', () => {
  const tokenCipher = { decrypt: jest.fn(() => 'plaintext-token') };
  const service = new InstagramAccountService(
    {} as never,
    {} as never,
    tokenCipher as never,
    {
      instagram: true,
      assertInstagram: jest.fn(),
      isEligibleInstagramPlan: () => true,
    } as never,
  );

  it('blocks every dependent send when legacy grants are unknown', () => {
    const legacy = account({
      grantSource: undefined,
      grantsVerifiedAt: undefined,
    });

    expect(() =>
      service.getAccessTokenForCapability(legacy, 'publishing'),
    ).toThrow('grant_unknown');
    expect(() =>
      service.getAccessTokenForCapability(legacy, 'comments'),
    ).toThrow('grant_unknown');
  });

  it('keeps publishing available when only subscription health is unavailable', () => {
    const subscriptionOutage = account({
      subscriptionCheckStatus: InstagramSubscriptionCheckStatus.UNAVAILABLE,
    });

    expect(
      service.getAccessTokenForCapability(subscriptionOutage, 'publishing'),
    ).toBe('plaintext-token');
    expect(() =>
      service.getAccessTokenForCapability(subscriptionOutage, 'comments'),
    ).toThrow('subscription_unavailable');
  });

  it('blocks the relevant feature when its verified grant is absent', () => {
    const noComments = account({
      scopes: INSTAGRAM_SCOPES.filter(
        (scope) => scope !== 'instagram_business_manage_comments',
      ),
    });

    expect(() =>
      service.getAccessTokenForCapability(noComments, 'comments'),
    ).toThrow('permission_missing');
    expect(service.getAccessTokenForCapability(noComments, 'publishing')).toBe(
      'plaintext-token',
    );
  });
});
