import { Cache, CACHE_MANAGER } from '@nestjs/cache-manager';
import { HttpService } from '@nestjs/axios';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import crypto from 'crypto';
import { firstValueFrom } from 'rxjs';
import { AppLocale } from 'src/libs/i18n/i18n.constants';

const AUTHORIZE_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_EXCHANGE_URL = 'https://oauth2.googleapis.com/token';
const USERINFO_URL = 'https://www.googleapis.com/oauth2/v3/userinfo';

/** `openid` is what makes the userinfo endpoint answer at all. */
const SCOPES = ['openid', 'email', 'profile'];

const STATE_PREFIX = 'google-oauth-state';
const STATE_TTL_SECONDS = 600;

const HANDOFF_PREFIX = 'google-oauth-handoff';
/**
 * Long enough for one page load, short enough that a code left in browser
 * history is dead before anyone could read it back out.
 */
const HANDOFF_TTL_SECONDS = 60;

/**
 * What the callback cannot learn from anything the browser sends it: which
 * language this visit is being conducted in, and where the person was heading
 * before they were asked to sign in.
 */
export interface GoogleOAuthState {
  locale?: AppLocale;
  /** An already-validated same-site relative path, or nothing. */
  redirect?: string;
}

/** The identity Google reports, and the only thing this flow keeps from it. */
export interface GoogleIdentity {
  email: string;
  emailVerified: boolean;
  firstName?: string;
  lastName?: string;
}

/**
 * Sign-in with a Google account, structured exactly like
 * `instagram/instagram.oauth.service.ts` because it is the same dance:
 *
 * 1. **`state`** — single-use, unguessable, cache-backed. The browser reaches
 *    Google by navigation, which cannot carry a JWT, so nothing in the callback
 *    query string is trusted; the locale and destination ride in the cache
 *    entry instead.
 * 2. **Identity from `/userinfo`, never from the token response.** Reading the
 *    profile endpoint is what lets this flow skip `id_token` signature
 *    verification, and therefore skip adding `google-auth-library`.
 *
 * The Google `access_token` and `id_token` are used once, here, and never
 * stored, logged or handed to the browser — unlike Instagram there is nothing
 * to call later.
 */
@Injectable()
export class GoogleOAuthService {
  private readonly logger = new Logger(GoogleOAuthService.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly httpService: HttpService,
    @Inject(CACHE_MANAGER) private readonly cacheManager: Cache,
  ) {}

  /** Whether the deployment can run this flow at all. */
  get isConfigured(): boolean {
    return Boolean(this.clientId && this.clientSecret && this.redirectUri);
  }

  async createAuthorizeUrl(state: GoogleOAuthState): Promise<string> {
    const token = crypto.randomBytes(32).toString('hex');
    await this.cacheManager.set(
      `${STATE_PREFIX}:${token}`,
      JSON.stringify(state),
      STATE_TTL_SECONDS * 1000,
    );

    const url = new URL(AUTHORIZE_URL);
    url.searchParams.set('client_id', this.clientId);
    url.searchParams.set('redirect_uri', this.redirectUri);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('scope', SCOPES.join(' '));
    url.searchParams.set('state', token);
    // Someone signed into two Google accounts is signing into *an account*
    // here, not into whichever one their browser happens to prefer.
    url.searchParams.set('prompt', 'select_account');

    return url.toString();
  }

  /** One-shot: a replayed callback resolves to null and is refused. */
  async consumeState(token?: string): Promise<GoogleOAuthState | null> {
    return this.consume<GoogleOAuthState>(`${STATE_PREFIX}:${token}`, token);
  }

  /** code → access token → identity. Neither token outlives this call. */
  async exchangeCode(code: string): Promise<GoogleIdentity> {
    const form = new URLSearchParams({
      code,
      client_id: this.clientId,
      client_secret: this.clientSecret,
      redirect_uri: this.redirectUri,
      grant_type: 'authorization_code',
    });

    const exchanged = await firstValueFrom(
      this.httpService.post(TOKEN_EXCHANGE_URL, form.toString(), {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      }),
    );

    const profile = await firstValueFrom(
      this.httpService.get(USERINFO_URL, {
        headers: { Authorization: `Bearer ${exchanged.data.access_token}` },
      }),
    );

    return {
      email: profile.data.email,
      // Strictly `true`: Google sends this as a boolean on `/oauth2/v3`, and
      // anything else — absent, `"false"`, a string — is not a verification.
      emailVerified: profile.data.email_verified === true,
      firstName: profile.data.given_name || undefined,
      lastName: profile.data.family_name || undefined,
    };
  }

  /**
   * Park a completed sign-in for the one page load that collects it.
   *
   * The panel keeps its tokens in `localStorage`, so they have to reach the
   * browser somehow — and a browser redirect is the one hop this flow does not
   * control. Putting them in the URL would write them into history, the
   * referrer and every access log in between, so the redirect carries an
   * opaque single-use code instead, exactly as `state` does on the way out.
   */
  async createHandoff(session: unknown): Promise<string> {
    const code = crypto.randomBytes(32).toString('hex');
    await this.cacheManager.set(
      `${HANDOFF_PREFIX}:${code}`,
      JSON.stringify(session),
      HANDOFF_TTL_SECONDS * 1000,
    );

    return code;
  }

  /** One-shot, like {@link consumeState}: a replayed code buys nothing. */
  async consumeHandoff<T>(code?: string): Promise<T | null> {
    return this.consume<T>(`${HANDOFF_PREFIX}:${code}`, code);
  }

  private async consume<T>(
    cacheKey: string,
    token?: string,
  ): Promise<T | null> {
    if (!token) return null;

    const raw = await this.cacheManager.get<string>(cacheKey);
    if (!raw) return null;

    await this.cacheManager.del(cacheKey);

    try {
      return JSON.parse(raw) as T;
    } catch {
      this.logger.warn('Discarded an unreadable Google OAuth cache entry.');
      return null;
    }
  }

  private get clientId(): string {
    return this.configService.get<string>('GOOGLE_CLIENT_ID');
  }

  private get clientSecret(): string {
    return this.configService.get<string>('GOOGLE_CLIENT_SECRET');
  }

  private get redirectUri(): string {
    return this.configService.get<string>('GOOGLE_REDIRECT_URI');
  }
}
