import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
} from 'class-validator';
import { AppLocale, SUPPORTED_LOCALES } from 'src/libs/i18n/i18n.constants';

export class SendEmailOtpDto {
  @IsNotEmpty()
  @IsEmail()
  email: string;

  /**
   * The locale the client already negotiated, so the code arrives in a language
   * the recipient reads. Same contract as `SendOtpDto.locale`: not a setting,
   * and anything unrecognised — or nothing at all — sends Persian.
   */
  @IsOptional()
  @IsIn(SUPPORTED_LOCALES)
  locale?: AppLocale;
}

export class VerifyEmailOtpDto {
  @IsNotEmpty()
  @IsEmail()
  email: string;

  /** Email codes are six digits; the phone flow's four are unchanged. */
  @IsNotEmpty()
  @IsString()
  @Length(6, 6)
  otp: string;

  @IsOptional()
  @IsString()
  deviceId?: string;
}
