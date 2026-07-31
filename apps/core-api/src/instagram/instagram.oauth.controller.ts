import { HttpService } from '@nestjs/axios';
import { Controller, Get, Logger, Query, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Response } from 'express';
import { firstValueFrom } from 'rxjs';

const AUTHORIZE_URL = 'https://www.instagram.com/oauth/authorize';
const TOKEN_EXCHANGE_URL = 'https://api.instagram.com/oauth/access_token';
const LONG_LIVED_EXCHANGE_URL = 'https://graph.instagram.com/access_token';
const PROFILE_URL = 'https://graph.instagram.com/me';

const SCOPES = [
  'instagram_business_basic',
  'instagram_business_manage_messages',
  'instagram_business_manage_comments',
  'instagram_business_content_publish',
  'instagram_business_manage_insights',
].join(',');

/**
 * M0 spike: proves the Instagram business-login OAuth dance end to end
 * (authorize -> callback -> short-lived -> long-lived token). No persistence —
 * the InstagramAccountEntity + refresh job are M1 (see docs/e2-state.md).
 */
@Controller('instagram/oauth')
export class InstagramOAuthController {
  private readonly logger = new Logger(InstagramOAuthController.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly httpService: HttpService,
  ) {}

  @Get('connect')
  connect(@Res() res: Response) {
    const clientId = this.configService.get<string>('INSTAGRAM_APP_ID');
    const redirectUri = this.configService.get<string>(
      'INSTAGRAM_REDIRECT_URI',
    );

    const url = new URL(AUTHORIZE_URL);
    url.searchParams.set('client_id', clientId);
    url.searchParams.set('redirect_uri', redirectUri);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('scope', SCOPES);

    return res.redirect(url.toString());
  }

  @Get('callback')
  async callback(
    @Query('code') code: string,
    @Query('error') error: string,
    @Query('error_reason') errorReason: string,
    @Query('error_description') errorDescription: string,
  ) {
    if (error) {
      this.logger.warn(
        `Instagram OAuth denied: ${error} / ${errorReason} / ${errorDescription}`,
      );
      return { connected: false, error, errorReason, errorDescription };
    }

    const clientId = this.configService.get<string>('INSTAGRAM_APP_ID');
    const clientSecret = this.configService.get<string>('INSTAGRAM_APP_SECRET');
    const redirectUri = this.configService.get<string>(
      'INSTAGRAM_REDIRECT_URI',
    );

    try {
      const shortLivedForm = new FormData();
      shortLivedForm.append('client_id', clientId);
      shortLivedForm.append('client_secret', clientSecret);
      shortLivedForm.append('grant_type', 'authorization_code');
      shortLivedForm.append('redirect_uri', redirectUri);
      shortLivedForm.append('code', code);

      const shortLivedResponse = await firstValueFrom(
        this.httpService.post(TOKEN_EXCHANGE_URL, shortLivedForm),
      );
      // NB: do NOT read `user_id` off this response. Instagram IDs exceed
      // Number.MAX_SAFE_INTEGER and arrive unquoted, so JSON.parse rounds them
      // (observed: real ...364131 parsed as ...364132). Identity comes from /me
      // below, which returns the IDs as strings.
      const { access_token: shortLivedToken } = shortLivedResponse.data;

      const longLivedResponse = await firstValueFrom(
        this.httpService.get(LONG_LIVED_EXCHANGE_URL, {
          params: {
            grant_type: 'ig_exchange_token',
            client_secret: clientSecret,
            access_token: shortLivedToken,
          },
        }),
      );
      const { access_token: longLivedToken, expires_in: expiresIn } =
        longLivedResponse.data;

      const profileResponse = await firstValueFrom(
        this.httpService.get(PROFILE_URL, {
          params: {
            fields: 'user_id,username,account_type',
            access_token: longLivedToken,
          },
        }),
      );
      const {
        user_id: igUserId,
        id: appScopedId,
        username,
        account_type: accountType,
      } = profileResponse.data;

      this.logger.log(
        `Instagram business login connected: igUserId=${igUserId} appScopedId=${appScopedId} username=${username} accountType=${accountType} expiresInSeconds=${expiresIn}`,
      );
      this.logger.log(
        `Long-lived token (copy into .env manually): ${longLivedToken}`,
      );

      return {
        connected: true,
        igUserId,
        appScopedId,
        username,
        accountType,
        expiresInSeconds: expiresIn,
        longLivedToken,
      };
    } catch (err) {
      this.logger.error(
        `Instagram OAuth token exchange failed: ${JSON.stringify(
          err?.response?.data ?? err.message,
        )}`,
      );
      return {
        connected: false,
        error: 'token_exchange_failed',
        detail: err?.response?.data ?? err.message,
      };
    }
  }
}
