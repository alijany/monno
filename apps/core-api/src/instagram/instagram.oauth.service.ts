import { Cache, CACHE_MANAGER } from '@nestjs/cache-manager';
import { HttpService } from '@nestjs/axios';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import crypto from 'crypto';
import { firstValueFrom } from 'rxjs';
import { ConnectedProfile } from './instagram.account.service';
import { INSTAGRAM_SCOPES } from './instagram.constants';

const AUTHORIZE_URL = 'https://www.instagram.com/oauth/authorize';
const TOKEN_EXCHANGE_URL = 'https://api.instagram.com/oauth/access_token';
const LONG_LIVED_EXCHANGE_URL = 'https://graph.instagram.com/access_token';
const PROFILE_URL = 'https://graph.instagram.com/me';

const STATE_PREFIX = 'ig-oauth-state';
const STATE_TTL_SECONDS = 600;

export interface OAuthState {
  agencyId: number;
  userId: number;
}

/**
 * The Instagram business-login dance (E4-1), owning the two things that make it
 * safe to run from an authenticated panel:
 *
 * 1. **`state`** — single-use, unguessable, cache-backed, carrying the agency.
 *    The browser reaches Meta by navigation, which cannot carry a JWT, so the
 *    grant is bound to the agency here rather than trusted from the callback.
 *    Same pattern as the phone-verification tokens in `auth.service.ts`.
 * 2. **Identity from `/me`, never from the token response.** Instagram ids
 *    exceed Number.MAX_SAFE_INTEGER and arrive unquoted, so `JSON.parse` rounds
 *    `user_id` (docs/e2-state.md). `/me` returns them as strings.
 *
 * Uses the **Instagram** app id/secret (Instagram → "API setup with Instagram
 * login"), not the Facebook one — the latter fails with `Invalid platform app`.
 */
@Injectable()
export class InstagramOAuthService {
  private readonly logger = new Logger(InstagramOAuthService.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly httpService: HttpService,
    @Inject(CACHE_MANAGER) private readonly cacheManager: Cache,
  ) {}

  async createAuthorizeUrl(state: OAuthState): Promise<string> {
    const token = crypto.randomBytes(32).toString('hex');
    await this.cacheManager.set(
      `${STATE_PREFIX}:${token}`,
      JSON.stringify(state),
      STATE_TTL_SECONDS * 1000,
    );

    const url = new URL(AUTHORIZE_URL);
    url.searchParams.set('client_id', this.appId);
    url.searchParams.set('redirect_uri', this.redirectUri);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('scope', INSTAGRAM_SCOPES.join(','));
    url.searchParams.set('state', token);

    return url.toString();
  }

  /** One-shot: a replayed callback resolves to null and is refused. */
  async consumeState(token?: string): Promise<OAuthState | null> {
    if (!token) return null;

    const cacheKey = `${STATE_PREFIX}:${token}`;
    const raw = await this.cacheManager.get<string>(cacheKey);
    if (!raw) return null;

    await this.cacheManager.del(cacheKey);

    try {
      const parsed = JSON.parse(raw) as OAuthState;
      return typeof parsed?.agencyId === 'number' ? parsed : null;
    } catch {
      return null;
    }
  }

  /** code → short-lived token → long-lived token → identity. */
  async exchangeCode(code: string): Promise<ConnectedProfile> {
    const shortLivedForm = new FormData();
    shortLivedForm.append('client_id', this.appId);
    shortLivedForm.append('client_secret', this.appSecret);
    shortLivedForm.append('grant_type', 'authorization_code');
    shortLivedForm.append('redirect_uri', this.redirectUri);
    shortLivedForm.append('code', code);

    const shortLived = await firstValueFrom(
      this.httpService.post(TOKEN_EXCHANGE_URL, shortLivedForm),
    );
    // Read `permissions` but never `user_id` — see the class comment.
    const grantedScopes: string[] = Array.isArray(shortLived.data?.permissions)
      ? shortLived.data.permissions
      : [...INSTAGRAM_SCOPES];

    const longLived = await firstValueFrom(
      this.httpService.get(LONG_LIVED_EXCHANGE_URL, {
        params: {
          grant_type: 'ig_exchange_token',
          client_secret: this.appSecret,
          access_token: shortLived.data.access_token,
        },
      }),
    );

    const accessToken: string = longLived.data.access_token;
    const expiresInSeconds: number | undefined = longLived.data.expires_in;

    const profile = await firstValueFrom(
      this.httpService.get(PROFILE_URL, {
        params: {
          fields: 'user_id,username,account_type',
          access_token: accessToken,
        },
      }),
    );

    this.logger.log(
      `Instagram business login exchanged for @${profile.data.username} (expires in ${expiresInSeconds}s)`,
    );

    return {
      igUserId: String(profile.data.user_id),
      appScopedId: profile.data.id ? String(profile.data.id) : undefined,
      username: profile.data.username,
      accountType: profile.data.account_type,
      accessToken,
      expiresInSeconds,
      scopes: grantedScopes,
    };
  }

  private get appId(): string {
    return this.configService.get<string>('INSTAGRAM_APP_ID');
  }

  private get appSecret(): string {
    return this.configService.get<string>('INSTAGRAM_APP_SECRET');
  }

  private get redirectUri(): string {
    return this.configService.get<string>('INSTAGRAM_REDIRECT_URI');
  }
}
