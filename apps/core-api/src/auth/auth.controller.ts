import {
  Body,
  Controller,
  Get,
  Logger,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import { Response } from 'express';
import { CodedThrottlerGuard } from 'src/libs/error/error.guard.throttler';
import { DEFAULT_LOCALE } from 'src/libs/i18n/i18n.constants';
import { UserEntity } from '../user/user.entity';
import { AuthService } from './auth.service';
import { CurrentUser } from './decorators/current-user.decorator';
import { SendEmailOtpDto, VerifyEmailOtpDto } from './dtos/email-otp.dto';
import { GoogleAuthorizeDto, GoogleSessionDto } from './dtos/google-oauth.dto';
import { GoogleOAuthService, GoogleOAuthState } from './google.oauth.service';
import { RefreshTokenDto, SendOtpDto, VerifyOtpDto } from './dtos/otp.dto'; // Import OTP DTOs and RefreshTokenDto
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { UpdatePhoneDto } from 'src/user/dtos/update-profile.dto';
import { SmsService } from 'src/sms/sms.service';
import { UserService } from 'src/user/user.service';
import {
  CodedBadRequestException,
  CodedServiceUnavailableException,
  CodedUnauthorizedException,
} from 'src/libs/error/error.exception.coded';
import {
  formPipes,
  validationPipes,
} from 'src/libs/error/error.pipe.validation';

/**
 * What the panel can be told about a Google round trip that did not end in a
 * session. Machine-readable; the panel owns the wording.
 */
type GoogleCallbackError =
  | 'denied'
  | 'invalid_state'
  | 'email_unverified'
  | 'exchange_failed';

/**
 * A destination we are willing to send someone to after login: same-site and
 * relative. `//host` is a protocol-relative *absolute* URL, so it is refused —
 * accepting it would turn this into an open redirect. Mirrors
 * `safeRedirectPath` in `auth.component.modal.tsx`.
 */
function isSafeRedirectPath(value?: string): boolean {
  return Boolean(value?.startsWith('/') && !value.startsWith('//'));
}

@Controller('auth')
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(
    private readonly authService: AuthService,
    private readonly userService: UserService,
    private readonly sms: SmsService,
    private readonly googleOAuth: GoogleOAuthService,
    private readonly configService: ConfigService,
  ) {}

  @UseGuards(JwtAuthGuard)
  @Get('profile')
  async getProfile(@CurrentUser() user: UserEntity) {
    return user;
  }

  /**
   * Every phone route goes through here. A deployment with `SMS_ENABLED=false`
   * has no way to deliver a code, so these endpoints refuse rather than
   * failing at send time — `SmsService.sendSms` only discovers missing
   * credentials once it is called, and reports it as a generic send failure.
   */
  private assertSmsEnabled() {
    if (!this.sms.isEnabled) {
      throw new CodedServiceUnavailableException(
        'auth.sms.disabled',
        'Signing in by phone number is not available on this deployment.',
      );
    }
  }

  // --- OTP Endpoints ---
  //
  // Explicitly throttled: the app registers ThrottlerModule but wires no global
  // guard, and these two are the unauthenticated front door — one spends SMS
  // credit per call, the other guesses a 4-digit code. Both matter more since
  // E4-1 gave the App Review account a fixed code.

  @Post('otp/send')
  @UseGuards(CodedThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async sendOtp(@Body(...formPipes) sendOtpDto: SendOtpDto) {
    this.assertSmsEnabled();

    return this.authService.sendOtp(sendOtpDto.phoneNumber, sendOtpDto.locale);
  }

  @Post('otp/verify')
  @UseGuards(CodedThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async verifyOtp(@Body(...formPipes) verifyOtpDto: VerifyOtpDto) {
    this.assertSmsEnabled();

    const result = await this.authService.verifyOtp(
      verifyOtpDto.phoneNumber,
      verifyOtpDto.otp,
      verifyOtpDto.deviceId,
    );

    // Return access token, refresh token and user info
    return {
      access_token: result.access_token,
      refresh_token: result.refresh_token,
      isNewUser: result.isNewUser,
      user: result.user,
    };
  }

  // --- Email OTP Endpoints ---
  //
  // The same front door for someone who has no phone number to give us.
  // Throttled like the phone pair: one spends a send, the other guesses a code.

  @Post('email/otp/send')
  @UseGuards(CodedThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async sendEmailOtp(@Body(...formPipes) sendEmailOtpDto: SendEmailOtpDto) {
    return this.authService.sendEmailOtp(
      sendEmailOtpDto.email,
      sendEmailOtpDto.locale,
    );
  }

  @Post('email/otp/verify')
  @UseGuards(CodedThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async verifyEmailOtp(
    @Body(...formPipes) verifyEmailOtpDto: VerifyEmailOtpDto,
  ) {
    const result = await this.authService.verifyEmailOtp(
      verifyEmailOtpDto.email,
      verifyEmailOtpDto.otp,
      verifyEmailOtpDto.deviceId,
    );

    return {
      access_token: result.access_token,
      refresh_token: result.refresh_token,
      isNewUser: result.isNewUser,
      user: result.user,
    };
  }

  // --- Google sign-in ---
  //
  // Three endpoints because a browser redirect carries neither a JWT on the
  // way out nor a place to put one on the way back: the panel asks for an
  // authorize URL, Google returns to the fixed public callback, and the panel
  // collects the session it minted with a single-use code. The callback path is
  // registered in the Google client (`GOOGLE_REDIRECT_URI`) and must match it
  // exactly; changing it requires a console change too.

  @Get('google/authorize')
  @UseGuards(CodedThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async googleAuthorize(@Query(...validationPipes) query: GoogleAuthorizeDto) {
    // Refuse before sending anyone to Google: an unconfigured client returns
    // them to an error they cannot act on, having left the product first.
    if (!this.googleOAuth.isConfigured) {
      throw new CodedServiceUnavailableException(
        'auth.google.unavailable',
        'Google sign-in is unavailable right now.',
      );
    }

    return {
      url: await this.googleOAuth.createAuthorizeUrl({
        locale: query.locale,
        // Validated here, on the only hop we can trust, so the callback never
        // has to decide whether a destination is ours.
        redirect: isSafeRedirectPath(query.redirect)
          ? query.redirect
          : undefined,
      }),
    };
  }

  @Get('google/callback')
  async googleCallback(
    @Res() res: Response,
    @Query('code') code?: string,
    @Query('state') state?: string,
    @Query('error') error?: string,
  ) {
    // Consume the state first, whatever else happened: a state token must not
    // survive the round trip it was minted for.
    const resolved = await this.googleOAuth.consumeState(state);

    if (error) {
      this.logger.warn(`Google sign-in denied: ${error}`);
      return this.backToLogin(res, resolved, 'denied');
    }

    if (!resolved || !code) {
      this.logger.warn(
        'Google sign-in callback with missing or already-used state.',
      );
      return this.backToLogin(res, resolved, 'invalid_state');
    }

    try {
      const identity = await this.googleOAuth.exchangeCode(code);
      const session = await this.authService.signInWithGoogle(
        identity,
        resolved.locale,
      );

      const handoff = await this.googleOAuth.createHandoff({
        access_token: session.access_token,
        refresh_token: session.refresh_token,
        isNewUser: session.isNewUser,
        user: session.user,
      });

      return this.backToLogin(res, resolved, undefined, handoff);
    } catch (err) {
      if (err?.code === 'auth.google.email_unverified') {
        return this.backToLogin(res, resolved, 'email_unverified');
      }

      // Never log the payload itself — a failed exchange can still echo a token.
      this.logger.error(
        `Google sign-in callback failed: ${
          err?.response?.data?.error ?? err?.message ?? 'unknown error'
        }`,
      );
      return this.backToLogin(res, resolved, 'exchange_failed');
    }
  }

  @Post('google/session')
  @UseGuards(CodedThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async googleSession(@Body(...validationPipes) dto: GoogleSessionDto) {
    const session = await this.googleOAuth.consumeHandoff<{
      access_token: string;
      refresh_token: string;
      isNewUser?: boolean;
      user: unknown;
    }>(dto.code);

    if (!session) {
      throw new CodedBadRequestException(
        'auth.google.session_expired',
        'This sign-in link has already been used or has expired.',
      );
    }

    return session;
  }

  /**
   * Land the visitor back on the login panel rather than on a JSON blob, in the
   * language the round trip started in — `localePrefix: 'as-needed'` means the
   * default locale keeps its unprefixed URLs.
   *
   * The session travels as an opaque single-use code, never as tokens on the
   * URL: a redirect target is written into browser history, the referrer and
   * every access log between here and the panel.
   */
  private backToLogin(
    res: Response,
    state: GoogleOAuthState | null,
    error?: GoogleCallbackError,
    handoff?: string,
  ) {
    const base = this.configService
      .get<string>('APP_PUBLIC_URL', 'http://localhost:8000')
      .replace(/\/$/, '');
    const locale = state?.locale;
    const prefix = locale && locale !== DEFAULT_LOCALE ? `/${locale}` : '';

    const url = new URL(`${base}${prefix}/login`);
    if (handoff) url.searchParams.set('google_session', handoff);
    if (error) url.searchParams.set('google_error', error);
    // Read by the panel's existing post-login redirect, and re-validated there.
    // Kept on a failure too, so a retry still knows where the visitor was going.
    if (state?.redirect) {
      url.searchParams.set('redirect', state.redirect);
    }

    return res.redirect(url.toString());
  }

  @Post('refresh')
  async refreshToken(@Body(...formPipes) refreshTokenDto: RefreshTokenDto) {
    const refreshToken = refreshTokenDto.refresh_token;

    if (!refreshToken) {
      throw new CodedUnauthorizedException(
        'auth.token.refresh_missing',
        'Refresh token not found',
      );
    }

    const result = await this.authService.refreshTokens(
      refreshToken,
      refreshTokenDto.deviceId,
    );

    // Return new access token, refresh token and user info
    return {
      access_token: result.access_token,
      refresh_token: result.refresh_token,
      user: result.user,
    };
  }

  @Patch('profile/phone')
  @UseGuards(JwtAuthGuard)
  async updatePhoneNumber(
    @CurrentUser() user: UserEntity,
    @Body(...formPipes) updatePhoneDto: UpdatePhoneDto,
  ) {
    this.assertSmsEnabled();

    // Verify OTP first
    await this.authService.verifyOtpForPhoneChange(
      updatePhoneDto.phoneNumber,
      updatePhoneDto.otp,
    );

    // Update phone number
    const updatedUser = await this.userService.updatePhoneNumber(
      user.id,
      updatePhoneDto.phoneNumber,
    );

    return updatedUser;
  }
}
