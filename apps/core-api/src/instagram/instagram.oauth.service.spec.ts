import { INSTAGRAM_SCOPES } from './instagram.constants';
import {
  InstagramExchangeError,
  InstagramOAuthService,
  parseShortLivedTokenResponse,
} from './instagram.oauth.service';

describe('InstagramOAuthService', () => {
  it('requests exactly the approved four permissions', async () => {
    const cache = { set: jest.fn() };
    const config = {
      get: jest.fn(
        (key: string) =>
          ({
            INSTAGRAM_APP_ID: 'app-id',
            INSTAGRAM_REDIRECT_URI: 'https://api.example.test/callback',
          }[key]),
      ),
    };
    const service = new InstagramOAuthService(
      config as never,
      {} as never,
      cache as never,
      {
        instagram: true,
        assertInstagram: jest.fn(),
        isEligibleInstagramPlan: () => true,
      } as never,
    );

    const url = new URL(
      await service.createAuthorizeUrl({ agencyId: 9, userId: 2 }),
    );
    expect(url.searchParams.get('scope')?.split(',')).toEqual([
      ...INSTAGRAM_SCOPES,
    ]);
    expect(url.searchParams.get('scope')).not.toContain('manage_insights');
  });

  it('normalizes the documented single-record CSV grant response', () => {
    expect(
      parseShortLivedTokenResponse({
        data: [
          {
            access_token: 'short-lived',
            permissions:
              'instagram_business_basic, instagram_business_manage_messages,instagram_business_basic',
          },
        ],
      }),
    ).toEqual({
      accessToken: 'short-lived',
      permissions: [
        'instagram_business_basic',
        'instagram_business_manage_messages',
      ],
    });
  });

  it('normalizes the live top-level grant response', () => {
    expect(
      parseShortLivedTokenResponse({
        access_token: 'short-lived',
        user_id: 1020304050607080,
        permissions: [
          'instagram_business_basic',
          ' instagram_business_manage_messages ',
          'instagram_business_basic',
        ],
      }),
    ).toEqual({
      accessToken: 'short-lived',
      permissions: [
        'instagram_business_basic',
        'instagram_business_manage_messages',
      ],
    });
  });

  it.each([
    { access_token: 'missing-grants' },
    { access_token: 'malformed-grants', permissions: [42] },
    { data: [] },
    {
      data: [
        { access_token: 'one', permissions: 'scope' },
        { access_token: 'two', permissions: 'scope' },
      ],
    },
    { data: [{ access_token: 'token' }] },
    { data: [{ access_token: 'token', permissions: 'scope,' }] },
  ])('rejects missing, multiple, or malformed grant evidence: %#', (body) => {
    expect(() => parseShortLivedTokenResponse(body)).toThrow(
      InstagramExchangeError,
    );
  });

  it('reports only a secret-safe response shape for malformed records', () => {
    const token = 'secret-short-lived-token';

    try {
      parseShortLivedTokenResponse({
        data: [{ access_token: token, permissions: [42] }],
      });
      throw new Error('Expected malformed response');
    } catch (error) {
      expect(error).toBeInstanceOf(InstagramExchangeError);
      const exchangeError = error as InstagramExchangeError;
      expect(exchangeError.meta).toEqual({
        message: 'Malformed Instagram token response',
        response_type: 'object',
        response_keys: ['data'],
        data_type: 'array',
        data_length: 1,
        record_keys: ['access_token', 'permissions'],
        access_token_type: 'string',
        permissions_type: 'array',
      });
      expect(JSON.stringify(exchangeError.meta)).not.toContain(token);
    }
  });
});
