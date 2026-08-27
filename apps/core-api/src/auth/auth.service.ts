import { CACHE_MANAGER, Cache } from '@nestjs/cache-manager'; // Import Cache
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import crypto from 'crypto';
import parsePhoneNumberFromString from 'libphonenumber-js';
import { AgencyMemberService } from 'src/agency/agency.member.service';
import { Role } from 'src/roles/roles.constants';
import { InvitationStatus } from 'src/roles/roles.entity';
import {
  AppLocale,
  isSupportedLocale,
  resolveLocale,
} from 'src/libs/i18n/i18n.constants';
import { EmailTemplate, renderEmail } from 'src/libs/i18n/i18n.templates.email';
import { renderSms, SmsTemplate } from 'src/libs/i18n/i18n.templates.sms';
import { MailService } from 'src/mail/mail.service';
import { SmsService } from 'src/sms/sms.service';
import { UserEntity } from '../user/user.entity';
import { UserService } from '../user/user.service';
import { GoogleIdentity } from './google.oauth.service';
import { JwtPayload } from './types/jwt-payload.interface';
import { RefreshJwtPayload } from './types/refresh-jwt-payload.interface';
import {
  CodedBadRequestException,
  CodedInternalServerErrorException,
  CodedUnauthorizedException,
} from 'src/libs/error/error.exception.coded';

@Injectable()
export class AuthService {
  constructor(
    private readonly userService: UserService,
    private readonly jwtService: JwtService,
    private readonly smsService: SmsService,
    private readonly mailService: MailService,
    private readonly configService: ConfigService,
    /** Pending agency invitations are claimed at login — see {@link verifyOtp}. */
    private readonly members: AgencyMemberService,
    @Inject(CACHE_MANAGER) private cacheManager: Cache,
  ) {}

  /**
   * Generates access and refresh tokens for a user
   */
  private generateTokens(user: UserEntity, deviceId?: string) {
    const accessPayload: JwtPayload = {
      // Nothing reads this claim — `jwt.strategy.ts` validates on `sub` alone —
      // but an email-only account has no phone, and a token carrying
      // `username: undefined` is worth not minting.
      username: user.phone ?? user.email ?? String(user.id),
      sub: user.id.toString(),
      isAdmin: user.roles.exists(
        (role) =>
          !role.agency &&
          role.role === Role.ADMIN &&
          role.invitationStatus === InvitationStatus.ACCEPTED,
      ),
    };

    const refreshPayload: RefreshJwtPayload = {
      sub: user.id.toString(),
      type: 'refresh',
      deviceId,
      iat: Math.floor(Date.now() / 1000),
    };

    const accessToken = this.jwtService.sign(accessPayload);
    const refreshToken = this.jwtService.sign(refreshPayload, {
      secret: this.configService.get('JWT_REFRESH_SECRET'),
      expiresIn: this.configService.get('REFRESH_TOKEN_TTL', '30d'),
    });

    return {
      access_token: accessToken,
      refresh_token: refreshToken,
    };
  }

  /**
   * Validates and decodes a refresh token
   */
  private async validateRefreshToken(
    refreshToken: string,
  ): Promise<RefreshJwtPayload> {
    try {
      const payload = this.jwtService.verify(refreshToken, {
        secret: this.configService.get<string>('JWT_REFRESH_SECRET'),
      }) as RefreshJwtPayload;

      if (payload.type !== 'refresh') {
        throw new CodedUnauthorizedException(
          'auth.token.invalid_type',
          'Invalid token type',
        );
      }

      return payload;
    } catch {
      throw new CodedUnauthorizedException(
        'auth.token.invalid_refresh',
        'Invalid refresh token',
      );
    }
  }

  /**
   * Refreshes access and refresh tokens
   */
  async refreshTokens(
    refreshToken: string,
    deviceId?: string,
  ): Promise<{
    access_token: string;
    refresh_token: string;
    user: Omit<UserEntity, 'password'>;
  }> {
    // Validate refresh token
    const payload = await this.validateRefreshToken(refreshToken);

    // Get user
    const user = await this.userService.findOne(
      { id: Number(payload.sub) },
      {
        populate: ['roles'] as never,
      },
    );

    if (!user) {
      throw new CodedUnauthorizedException(
        'auth.user.not_found',
        'User not found',
      );
    }

    // Generate new tokens
    const tokens = this.generateTokens(user, deviceId);

    if ('password' in user) {
      delete user.password;
    }

    return {
      ...tokens,
      user,
    };
  }

  /**
   * Generates a secure random OTP code of a specified length.
   *
   * @param length The desired length of the OTP code (typically 6 or 8).
   * @returns A string representing the OTP code.
   */
  generateOtp(length = 6) {
    if (length <= 0) {
      throw new Error('OTP length must be a positive integer.');
    }
    // Calculate the minimum and maximum values for the desired length
    // e.g., for length 6, min = 100000, max = 999999
    const min = Math.pow(10, length - 1);
    const max = Math.pow(10, length) - 1;

    // Generate a cryptographically secure random integer within the range
    // Adding 1 to max because crypto.randomInt's upper bound is exclusive
    const otp = crypto.randomInt(min, max + 1);

    // Convert to string and return
    return otp.toString();
  }

  /**
   * Send OTP for login/registration
   * Charges the user themselves (if they exist)
   *
   * The locale travels with the *send*, because that is the only half of the
   * exchange the sender's browser is present for — and the recipient may have
   * no user row yet to have stored one. It is parked beside the code so
   * {@link verifyOtp} can record it once the row exists.
   */
  async sendOtp(phoneNumber: string, locale?: AppLocale) {
    const validatedPhone = parsePhoneNumberFromString(phoneNumber, 'IR');

    if (!validatedPhone?.isValid()) {
      throw new CodedBadRequestException(
        'auth.phone.invalid_format',
        'Phone number format is invalid.',
      );
    }
    const cacheKey = `otp:${validatedPhone.number}`;
    const otp = this.generateOtp(+this.configService.get('OTP_LENGTH', 4));
    const ttl = +this.configService.get('OTP_EXPIRATION', 300); // 5 minutes

    try {
      await this.cacheManager.set(cacheKey, otp, ttl * 1000);

      // Only when the client reported a language we actually ship. Parking `fa`
      // for a client that said nothing — or said something unrecognised — would
      // be a guess written down as a record, and would reset an English reader
      // on their next sign-in. The send below still falls back to Persian.
      const localeCacheKey = this.otpLocaleCacheKey(validatedPhone.number);
      if (isSupportedLocale(locale)) {
        await this.cacheManager.set(localeCacheKey, locale, ttl * 1000);
      } else {
        await this.cacheManager.del(localeCacheKey);
      }

      if (process.env.NODE_ENV === 'development') {
        console.log(`OTP for ${validatedPhone.number}: ${otp}`);
        return;
      }

      const result = await this.smsService.sendSms(
        renderSms(SmsTemplate.OTP, locale, { otp }),
        validatedPhone.nationalNumber,
      );

      if (!result.success) {
        throw Error();
      }
    } catch (error) {
      console.error('Error sending OTP:', error);
      throw new CodedInternalServerErrorException(
        'auth.otp.send_failed',
        'Could not send the one-time password.',
      );
    }
  }

  /**
   * Where the locale reported on the send half of an OTP exchange waits.
   *
   * A second key rather than a richer cached value: the code itself is read
   * back as a bare string by the phone-change flow too, and a shape change
   * there would break a login for the length of one TTL.
   *
   * `identity` is whatever the code was sent to — a phone number, or
   * `email:<address>` — so the two channels cannot collide on one key.
   */
  private otpLocaleCacheKey(identity: string): string {
    return `otp-locale:${identity}`;
  }

  /**
   * Take the locale parked by {@link sendOtp} or {@link sendEmailOtp},
   * clearing it so it cannot be read a second time by a later exchange.
   * Undefined means the client never reported one — which is not the same as
   * reporting Persian, and must leave whatever is already on the user alone.
   */
  private async consumeOtpLocale(
    identity: string,
  ): Promise<AppLocale | undefined> {
    const cacheKey = this.otpLocaleCacheKey(identity);
    const stored = await this.cacheManager.get<string>(cacheKey);
    await this.cacheManager.del(cacheKey);

    return stored ? resolveLocale(stored) : undefined;
  }

  /**
   * Verify OTP from cache with custom cache key
   * @param cacheKey The cache key where OTP is stored
   * @param otp The OTP to verify
   * @returns The validated phone number
   */
  async verifyOtpFromCache(cacheKey: string, otp: string): Promise<string> {
    const storedOtp = await this.cacheManager.get<string>(cacheKey);

    if (!storedOtp) {
      throw new CodedBadRequestException(
        'auth.otp.expired',
        'The one-time password has expired or was not found.',
      );
    }

    if (storedOtp !== otp) {
      throw new CodedBadRequestException(
        'auth.otp.invalid',
        'The one-time password is invalid.',
      );
    }

    // OTP is valid, remove it from cache
    await this.cacheManager.del(cacheKey);
    return storedOtp;
  }

  /**
   * Generate a phone verification token after successful OTP verification
   * Token is short-lived and proves the phone was verified
   */
  async generateVerificationToken(
    scope: string,
    phoneNumber: string,
  ): Promise<string> {
    const token = crypto.randomBytes(32).toString('hex');
    const cacheKey = `phone-verification:${token}`;
    const data = JSON.stringify({ scope, phoneNumber });
    const ttl = 600; // 10 minutes

    await this.cacheManager.set(cacheKey, data, ttl * 1000);
    return token;
  }

  /**
   * Validate a phone verification token
   * Returns the verified phone number if valid, scoped to projectId
   */
  async validateVerificationToken(
    token: string,
    expectedScope: string,
  ): Promise<string | null> {
    const cacheKey = `phone-verification:${token}`;
    const data = await this.cacheManager.get<string>(cacheKey);

    if (!data) {
      return null;
    }

    try {
      const parsed = JSON.parse(data);
      if (parsed.scope === expectedScope) {
        // Token is valid, delete it (one-time use)
        await this.cacheManager.del(cacheKey);
        return parsed.phoneNumber;
      }
    } catch {
      return null;
    }

    return null;
  }

  async verifyOtpForPhoneChange(
    phoneNumber: string,
    otp: string,
  ): Promise<boolean> {
    const validatedPhone = parsePhoneNumberFromString(phoneNumber, 'IR');
    if (!validatedPhone?.isValid()) {
      throw new CodedBadRequestException(
        'auth.phone.invalid_format',
        'Phone number format is invalid.',
      );
    }

    const cacheKey = `otp:${validatedPhone.number}`;
    await this.verifyOtpFromCache(cacheKey, otp);
    return true;
  }

  async verifyOtp(
    phoneNumber: string,
    otp: string,
    deviceId?: string,
  ): Promise<{
    access_token: string;
    refresh_token: string;
    user: Omit<UserEntity, 'password'>;
    isNewUser?: boolean;
  }> {
    const validatedPhone = parsePhoneNumberFromString(phoneNumber, 'IR');
    if (!validatedPhone?.isValid()) {
      throw new CodedBadRequestException(
        'auth.phone.invalid_format',
        'Phone number format is invalid.',
      );
    }

    const cacheKey = `otp:${validatedPhone.number}`;
    const storedOtp = await this.cacheManager.get<string>(cacheKey);

    if (!storedOtp) {
      throw new CodedUnauthorizedException(
        'auth.otp.expired',
        'The one-time password has expired or was not found.',
      );
    }

    if (storedOtp !== otp) {
      throw new CodedUnauthorizedException(
        'auth.otp.invalid',
        'The one-time password is invalid.',
      );
    }

    // OTP is valid, remove it from cache
    await this.cacheManager.del(cacheKey);

    const locale = await this.consumeOtpLocale(validatedPhone.number);

    return this.completeSignIn(
      { phone: validatedPhone.number },
      locale,
      deviceId,
    );
  }

  /**
   * Everything a proven identity earns, however it was proven — a one-time
   * code sent to a phone or an address, or a verified Google account.
   *
   * Find or create the account, record the language the exchange was conducted
   * in, claim any pending agency invitation, and mint the pair of tokens. It
   * lives in one place because *claiming an invitation is part of signing in*:
   * a second sign-in method that re-derived this tail would silently drop
   * invitations for everyone who arrived through it.
   *
   * `profile` is only ever used to fill a field that is empty. A provider's
   * idea of someone's name never overwrites the one they typed themselves.
   */
  private async completeSignIn(
    identity: { phone: string } | { email: string },
    locale: AppLocale | undefined,
    deviceId?: string,
    profile?: { firstName?: string; lastName?: string },
  ): Promise<{
    access_token: string;
    refresh_token: string;
    user: Omit<UserEntity, 'password'>;
    isNewUser?: boolean;
  }> {
    const phone = 'phone' in identity ? identity.phone : undefined;
    const email = 'email' in identity ? identity.email : undefined;

    let user = await this.userService.findOne(identity, {
      populate: ['roles'] as never,
    });

    let isNewUser = false;
    if (!user) {
      // If user doesn't exist, create a basic profile.
      // You might want more details or a different flow here.
      try {
        user = await this.userService.create({
          phone,
          email,
          firstName: profile?.firstName,
          lastName: profile?.lastName,
          // The code that just verified is what proves the address; there is
          // no second confirmation step to wait for.
          emailVerifiedAt: email ? new Date() : undefined,
          locale,
          roles: [
            {
              role: Role.USER,
              invitationStatus: InvitationStatus.ACCEPTED,
            },
          ],
        });

        isNewUser = true;
      } catch (error) {
        console.error('Error creating user during OTP verification:', error);
        throw new CodedInternalServerErrorException(
          'auth.account.processing_failed',
          'Could not process the user account.',
        );
      }
    }

    // Record the language this sign-in was conducted in. Rewritten on every
    // verification rather than only at creation: it is a running record of how
    // this person actually reads the product, and the escalation SMS — sent
    // with no request to negotiate from — is the only thing that reads it.
    let changed = false;
    if (locale && user.locale !== locale) {
      user.locale = locale;
      changed = true;
    }

    if (email && !user.emailVerifiedAt) {
      user.emailVerifiedAt = new Date();
      changed = true;
    }

    if (profile?.firstName && !user.firstName) {
      user.firstName = profile.firstName;
      changed = true;
    }

    if (profile?.lastName && !user.lastName) {
      user.lastName = profile.lastName;
      changed = true;
    }

    if (changed) {
      try {
        await this.userService.persistAndFlush(user);
      } catch (error) {
        console.error('Could not record the locale of this sign-in:', error);
      }
    }

    // Logging in with the invited number *is* the acceptance — the same trust
    // model the login itself runs on, and the reason an agency invitation needs
    // no link, no second signup and no separate table. Never fatal: a failure
    // here must not cost someone their login, and the next verification retries
    // it anyway.
    try {
      await this.members.acceptPendingInvitations(user.id);
    } catch (error) {
      console.error('Could not accept pending agency invitations:', error);
    }

    // Generate JWT tokens
    const tokens = this.generateTokens(user, deviceId);

    return {
      ...tokens,
      user,
      isNewUser, // Flag for first-time user message
    };
  }

  /**
   * Lowercase and trim, and nothing else. Stripping plus-addressing or dots
   * would merge `a+x@` and `a@` — which can be two different people — into one
   * account.
   */
  private normaliseEmail(email: string): string {
    return email.trim().toLowerCase();
  }

  /**
   * Send a six-digit code to an email address.
   *
   * The locale travels with the send for the same reason it does on the phone
   * flow: the recipient may have no user row yet to have stored one.
   *
   * Unlike the phone flow, development still attempts delivery whenever SMTP
   * is configured — the log line is an addition, not a substitute. An email
   * costs nothing to send, and this is what makes the transport verifiable
   * without changing `NODE_ENV`.
   */
  async sendEmailOtp(email: string, locale?: AppLocale) {
    const normalisedEmail = this.normaliseEmail(email);
    const cacheKey = `otp:email:${normalisedEmail}`;
    const otp = this.generateOtp(6);
    const ttl = +this.configService.get('OTP_EXPIRATION', 300); // 5 minutes

    try {
      await this.cacheManager.set(cacheKey, otp, ttl * 1000);

      const localeCacheKey = this.otpLocaleCacheKey(`email:${normalisedEmail}`);
      if (isSupportedLocale(locale)) {
        await this.cacheManager.set(localeCacheKey, locale, ttl * 1000);
      } else {
        await this.cacheManager.del(localeCacheKey);
      }

      if (process.env.NODE_ENV === 'development') {
        console.log(`Email OTP for ${normalisedEmail}: ${otp}`);
      }

      const message = renderEmail(EmailTemplate.OTP, locale, { otp });
      const result = await this.mailService.sendMail({
        to: normalisedEmail,
        ...message,
      });

      if (!result.success) {
        throw Error();
      }
    } catch (error) {
      console.error('Error sending email OTP:', error);
      throw new CodedInternalServerErrorException(
        'auth.otp.send_failed',
        'Could not send the one-time password.',
      );
    }
  }

  /**
   * Verify a code sent by email and sign the person in. An address that
   * matches no row creates a new account: email is a second, independent
   * identity, never a link to an existing phone account.
   */
  async verifyEmailOtp(
    email: string,
    otp: string,
    deviceId?: string,
  ): Promise<{
    access_token: string;
    refresh_token: string;
    user: Omit<UserEntity, 'password'>;
    isNewUser?: boolean;
  }> {
    const normalisedEmail = this.normaliseEmail(email);

    await this.verifyOtpFromCache(`otp:email:${normalisedEmail}`, otp);

    const locale = await this.consumeOtpLocale(`email:${normalisedEmail}`);

    return this.completeSignIn({ email: normalisedEmail }, locale, deviceId);
  }

  /**
   * Sign in the holder of a Google account, after
   * {@link GoogleOAuthService.exchangeCode} has established who they are.
   *
   * The verification check is here rather than at the caller because it is the
   * whole basis of trusting the address: an unverified Google email is an
   * unproven claim to an address that may already be someone else's account.
   *
   * A matching row is the *same identity*, not a link — and a phone-only
   * account for the same human is deliberately neither found nor merged
   * (founder decision 2026-08-27: no account linking in v1).
   */
  async signInWithGoogle(
    identity: GoogleIdentity,
    locale?: AppLocale,
  ): Promise<{
    access_token: string;
    refresh_token: string;
    user: Omit<UserEntity, 'password'>;
    isNewUser?: boolean;
  }> {
    if (!identity.emailVerified || !identity.email) {
      throw new CodedBadRequestException(
        'auth.google.email_unverified',
        'This Google account has no verified email address.',
      );
    }

    return this.completeSignIn(
      { email: this.normaliseEmail(identity.email) },
      locale,
      undefined,
      { firstName: identity.firstName, lastName: identity.lastName },
    );
  }
}
