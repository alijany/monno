import { of, throwError } from 'rxjs';
import { InstagramAccountEntity } from './instagram-account.entity';
import { InstagramCapabilityService } from './instagram.capability.service';
import {
  INSTAGRAM_SCOPES,
  InstagramGrantSource,
  InstagramSubscriptionCheckStatus,
  InstagramTokenCheckStatus,
} from './instagram.constants';

function account(scopes: string[] = [...INSTAGRAM_SCOPES]) {
  return Object.assign(new InstagramAccountEntity(), {
    id: 2,
    igUserId: '17841444116876098',
    scopes,
    grantSource: InstagramGrantSource.OAUTH_TOKEN_RESPONSE,
    grantsVerifiedAt: new Date('2026-09-19T12:00:00.000Z'),
  });
}

function harness() {
  const http = { get: jest.fn(), post: jest.fn() };
  const accounts = {
    getAccessToken: jest.fn(() => 'token'),
    markTokenInvalid: jest.fn(),
    recordTokenCheck: jest.fn(),
    recordSubscriptionCheck: jest.fn(),
  };
  return {
    http,
    accounts,
    service: new InstagramCapabilityService(
      http as never,
      accounts as never,
      {
        instagram: true,
        assertInstagram: jest.fn(),
        isEligibleInstagramPlan: () => true,
      } as never,
    ),
  };
}

describe('InstagramCapabilityService', () => {
  it('idempotently subscribes granted fields and persists the read-back', async () => {
    const { service, http, accounts } = harness();
    http.get.mockImplementation((url: string) =>
      url.endsWith('/me')
        ? of({
            data: {
              user_id: '17841444116876098',
              username: 'veravoy_com',
            },
          })
        : of({
            data: {
              data: [
                {
                  id: 'app',
                  subscribed_fields: ['messages', 'comments'],
                },
              ],
            },
          }),
    );
    http.post.mockReturnValue(of({ data: { success: true } }));

    await service.repair(account());
    await service.repair(account());

    expect(http.post).toHaveBeenNthCalledWith(
      1,
      'https://graph.instagram.com/v21.0/17841444116876098/subscribed_apps',
      null,
      {
        params: {
          subscribed_fields: 'comments,messages',
          access_token: 'token',
        },
      },
    );
    expect(http.post).toHaveBeenCalledTimes(2);
    expect(accounts.recordTokenCheck).toHaveBeenCalledWith(
      expect.any(InstagramAccountEntity),
      InstagramTokenCheckStatus.VERIFIED,
    );
    expect(accounts.recordSubscriptionCheck).toHaveBeenCalledWith(
      expect.any(InstagramAccountEntity),
      InstagramSubscriptionCheckStatus.VERIFIED,
      ['messages', 'comments'],
    );
  });

  it('subscribes only the field whose grant is verified', async () => {
    const { service, http } = harness();
    http.get
      .mockReturnValueOnce(of({ data: { user_id: '17841444116876098' } }))
      .mockReturnValueOnce(
        of({
          data: { data: [{ id: 'app', subscribed_fields: ['messages'] }] },
        }),
      );
    http.post.mockReturnValue(of({ data: { success: true } }));
    const scopes = INSTAGRAM_SCOPES.filter(
      (scope) => scope !== 'instagram_business_manage_comments',
    );

    await service.repair(account(scopes));

    expect(http.post.mock.calls[0][2].params.subscribed_fields).toBe(
      'messages',
    );
  });

  it('does not turn legacy assumed scopes into subscription authority', async () => {
    const { service, http } = harness();
    http.get
      .mockReturnValueOnce(of({ data: { user_id: '17841444116876098' } }))
      .mockReturnValueOnce(
        of({
          data: {
            data: [{ id: 'app', subscribed_fields: ['messages', 'comments'] }],
          },
        }),
      );
    const legacy = account();
    legacy.grantSource = undefined;
    legacy.grantsVerifiedAt = undefined;

    await service.repair(legacy);

    expect(http.post).not.toHaveBeenCalled();
  });

  it('treats an empty read-back as verified missing subscriptions', async () => {
    const { service, http, accounts } = harness();
    http.get
      .mockReturnValueOnce(of({ data: { user_id: '17841444116876098' } }))
      .mockReturnValueOnce(of({ data: { data: [] } }));
    const legacy = account();
    legacy.grantSource = undefined;
    legacy.grantsVerifiedAt = undefined;

    await service.repair(legacy);

    expect(accounts.recordSubscriptionCheck).toHaveBeenCalledWith(
      legacy,
      InstagramSubscriptionCheckStatus.VERIFIED,
      [],
    );
  });

  it('keeps the token valid but records subscription failure as unavailable', async () => {
    const { service, http, accounts } = harness();
    http.get.mockReturnValueOnce(
      of({ data: { user_id: '17841444116876098' } }),
    );
    http.post.mockReturnValue(
      throwError(() => ({ response: { status: 503 } })),
    );

    await service.repair(account());

    expect(accounts.markTokenInvalid).not.toHaveBeenCalled();
    expect(accounts.recordTokenCheck).toHaveBeenCalledWith(
      expect.any(InstagramAccountEntity),
      InstagramTokenCheckStatus.VERIFIED,
    );
    expect(accounts.recordSubscriptionCheck).toHaveBeenCalledWith(
      expect.any(InstagramAccountEntity),
      InstagramSubscriptionCheckStatus.UNAVAILABLE,
    );
  });

  it('marks an OAuth error as an invalid token instead of a Meta outage', async () => {
    const { service, http, accounts } = harness();
    http.get.mockReturnValue(
      throwError(() => ({
        response: { status: 400, data: { error: { code: 190 } } },
      })),
    );

    const target = account();
    await service.repair(target);

    expect(accounts.markTokenInvalid).toHaveBeenCalledWith(target);
    expect(accounts.recordSubscriptionCheck).not.toHaveBeenCalled();
  });
});
