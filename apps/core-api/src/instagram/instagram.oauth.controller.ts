import { ProductCapabilitiesService } from 'src/product-capabilities/product-capabilities.service';
import { Controller, Get, Logger, Post, Query, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Response } from 'express';
import { AgencyEntity } from 'src/agency/agency.entity';
import { AgencyMemberService } from 'src/agency/agency.member.service';
import {
  AgencyPermission,
  permissionsForRole,
} from 'src/agency/agency.permissions';
import { AgencyService } from 'src/agency/agency.service';
import { CurrentAgency } from 'src/agency/decorators/current-agency.decorator';
import { AgencyScoped } from 'src/agency/decorators/require-agency-permission.decorator';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import { TokenCipherService } from 'src/libs/crypto/crypto.service.token-cipher';
import { UserEntity } from 'src/user/user.entity';
import { InstagramAccountService } from './instagram.account.service';
import {
  InstagramExchangeError,
  InstagramOAuthService,
} from './instagram.oauth.service';
import { CodedServiceUnavailableException } from 'src/libs/error/error.exception.coded';
import { InstagramCapabilityService } from './instagram.capability.service';

/** Machine-readable outcomes; the panel owns the wording. */
type CallbackOutcome =
  | 'unavailable'
  | 'connected'
  | 'denied'
  | 'invalid_state'
  | 'account_taken'
  | 'exchange_failed';

/**
 * Connect flow for the agency panel (E4-1).
 *
 * Two endpoints because a browser redirect cannot carry a JWT: the panel asks
 * (authenticated) for an authorize URL bound to its agency, navigates to Meta,
 * and Meta returns to the public callback — which identifies the agency from
 * the signed `state`, never from anything the caller supplies.
 *
 * The callback path is registered in the Meta app settings
 * (`INSTAGRAM_REDIRECT_URI`); changing it requires a dashboard change too.
 */
@Controller('instagram/oauth')
export class InstagramOAuthController {
  private readonly logger = new Logger(InstagramOAuthController.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly oauthService: InstagramOAuthService,
    private readonly accountService: InstagramAccountService,
    private readonly capabilities: InstagramCapabilityService,
    private readonly agencyService: AgencyService,
    private readonly members: AgencyMemberService,
    private readonly tokenCipher: TokenCipherService,
    private readonly availability: ProductCapabilitiesService,
  ) {}

  @Post('authorize-url')
  @AgencyScoped(AgencyPermission.INSTAGRAM_CONNECT)
  async authorizeUrl(
    @CurrentAgency() agency: AgencyEntity,
    @CurrentUser() user: UserEntity,
  ) {
    this.availability.assertInstagram();
    // Refuse before sending anyone to Meta: coming back with a token we cannot
    // store would burn the grant and strand the agency mid-flow.
    if (!this.tokenCipher.isConfigured) {
      throw new CodedServiceUnavailableException(
        'instagram.oauth.unavailable',
        'Instagram connection is unavailable right now. Contact support.',
      );
    }

    return {
      url: await this.oauthService.createAuthorizeUrl({
        agencyId: agency.id,
        userId: user.id,
      }),
    };
  }

  @Get('callback')
  async callback(
    @Res() res: Response,
    @Query('code') code?: string,
    @Query('state') state?: string,
    @Query('error') error?: string,
    @Query('error_reason') errorReason?: string,
  ) {
    // Consume the state first, whatever else happened: a state token must not
    // survive the round trip it was minted for.
    const resolved = await this.oauthService.consumeState(state);
    if (!this.availability.instagram) return this.back(res, 'unavailable');

    if (error) {
      this.logger.warn(`Instagram OAuth denied: ${error} / ${errorReason}`);
      return this.back(res, 'denied');
    }

    if (!resolved || !code) {
      this.logger.warn(
        'Instagram OAuth callback with missing or already-used state.',
      );
      return this.back(res, 'invalid_state');
    }

    try {
      const agency = await this.agencyService.getByIdOrThrow(resolved.agencyId);

      // The state is minted before the round trip to Meta, so permission is
      // re-checked on the way back: a grant started by someone who has since
      // been removed from the agency must not land a token on it.
      const role = await this.members.getUserRole(
        resolved.userId,
        resolved.agencyId,
      );
      if (
        !role ||
        !permissionsForRole(role).includes(AgencyPermission.INSTAGRAM_CONNECT)
      ) {
        this.logger.warn(
          `Instagram OAuth callback for agency ${resolved.agencyId}: user ${resolved.userId} may no longer connect it.`,
        );
        return this.back(res, 'invalid_state');
      }

      const profile = await this.oauthService.exchangeCode(code);
      const account = await this.accountService.connect(agency, profile);
      // Subscription failure is persisted as partial capability health. It
      // must not roll back the valid identity/token or force another grant.
      await this.capabilities.repair(account, profile.accessToken);

      return this.back(res, 'connected');
    } catch (err) {
      if (err?.status === 409) {
        return this.back(res, 'account_taken');
      }

      // Never log the payload itself — a failed exchange can still echo a token.
      // `InstagramExchangeError` has already reduced Meta's response to a
      // secret-safe summary; anything else falls back to its message.
      if (err instanceof InstagramExchangeError) {
        this.logger.error(
          `Instagram OAuth callback failed for agency ${resolved.agencyId}: ` +
            `step=${err.step} status=${err.httpStatus ?? 'n/a'} ` +
            `meta=${JSON.stringify(err.meta ?? {})} ` +
            `fbtrace_id=${err.fbtraceId ?? 'n/a'}` +
            (err.rawBody ? ` body=${err.rawBody}` : ''),
        );
      } else {
        this.logger.error(
          `Instagram OAuth callback failed for agency ${resolved.agencyId}: ${
            err?.response?.data?.error_message ??
            err?.message ??
            'unknown error'
          }`,
        );
      }
      return this.back(res, 'exchange_failed');
    }
  }

  /**
   * Land the agency back in the panel rather than on a JSON blob: the spike's
   * JSON response stranded the user outside the product at the exact moment
   * the connection succeeded.
   */
  private back(res: Response, outcome: CallbackOutcome) {
    const base = this.configService.get<string>(
      'APP_PUBLIC_URL',
      'http://localhost:8000',
    );

    // The connection tab moved under `/dashboard/agency` (E4-11). The old path
    // still redirects here and forwards `?result=`, so a grant in flight across
    // the deploy is not stranded.
    return res.redirect(
      `${base.replace(/\/$/, '')}/dashboard/agency/instagram?result=${outcome}`,
    );
  }
}
