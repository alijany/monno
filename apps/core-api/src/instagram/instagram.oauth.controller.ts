import {
  Controller,
  Get,
  Logger,
  NotFoundException,
  Post,
  Query,
  Res,
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Response } from 'express';
import { AgencyService } from 'src/agency/agency.service';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { TokenCipherService } from 'src/libs/crypto/crypto.service.token-cipher';
import { UserEntity } from 'src/user/user.entity';
import { InstagramAccountService } from './instagram.account.service';
import { InstagramOAuthService } from './instagram.oauth.service';

/** Machine-readable outcomes; the panel owns the wording. */
type CallbackOutcome =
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
    private readonly agencyService: AgencyService,
    private readonly tokenCipher: TokenCipherService,
  ) {}

  @Post('authorize-url')
  @UseGuards(JwtAuthGuard)
  async authorizeUrl(@CurrentUser() user: UserEntity) {
    // Refuse before sending anyone to Meta: coming back with a token we cannot
    // store would burn the grant and strand the agency mid-flow.
    if (!this.tokenCipher.isConfigured) {
      throw new ServiceUnavailableException(
        'اتصال اینستاگرام در حال حاضر در دسترس نیست. با پشتیبانی تماس بگیرید.',
      );
    }

    const agency = await this.agencyService.findByOwner(user.id);
    if (!agency) {
      throw new NotFoundException(
        'ابتدا مشخصات آژانس خود را ثبت کنید، سپس حساب اینستاگرام را متصل کنید.',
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
      const profile = await this.oauthService.exchangeCode(code);
      await this.accountService.connect(agency, profile);

      return this.back(res, 'connected');
    } catch (err) {
      if (err?.status === 409) {
        return this.back(res, 'account_taken');
      }

      // Never log the payload itself — a failed exchange can still echo a token.
      this.logger.error(
        `Instagram OAuth callback failed for agency ${resolved.agencyId}: ${
          err?.response?.data?.error_message ?? err?.message ?? 'unknown error'
        }`,
      );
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
