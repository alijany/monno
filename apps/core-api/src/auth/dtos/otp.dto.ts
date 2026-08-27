import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsPhoneNumber,
  IsString,
  Length,
} from 'class-validator';
import { AppLocale, SUPPORTED_LOCALES } from 'src/libs/i18n/i18n.constants';

export class SendOtpDto {
  @IsNotEmpty()
  @IsPhoneNumber(null) // Use null for region code to allow any country code
  phoneNumber: string;

  /**
   * The locale the client already negotiated, so the OTP arrives in a language
   * the recipient reads. Not a user setting and not a choice: the PWA reports
   * what the edge decided (`docs/engine/localization.md`). Anything else — or
   * nothing at all — sends Persian.
   */
  @IsOptional()
  @IsIn(SUPPORTED_LOCALES)
  locale?: AppLocale;
}

export class VerifyOtpDto {
  @IsNotEmpty()
  @IsPhoneNumber(null)
  phoneNumber: string;

  @IsNotEmpty()
  @IsString()
  @Length(4, 4)
  otp: string;

  @IsOptional()
  @IsString()
  referralCode?: string;

  @IsOptional()
  @IsString()
  deviceId?: string;
}

export class RefreshTokenDto {
  @IsOptional()
  @IsString()
  deviceId?: string;

  @IsNotEmpty()
  @IsString()
  refresh_token: string;
}
