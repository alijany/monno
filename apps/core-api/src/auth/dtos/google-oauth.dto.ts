import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { AppLocale, SUPPORTED_LOCALES } from 'src/libs/i18n/i18n.constants';

export class GoogleAuthorizeDto {
  /**
   * The locale the client already negotiated. It rides in the cached `state`
   * rather than on the callback URL, because the callback is reached by a
   * redirect from Google and nothing in its query string is ours.
   */
  @IsOptional()
  @IsIn(SUPPORTED_LOCALES)
  locale?: AppLocale;

  /**
   * Where the visitor was heading before they were asked to sign in. Only a
   * same-site relative path survives — see `isSafeRedirectPath`.
   */
  @IsOptional()
  @IsString()
  @MaxLength(512)
  redirect?: string;
}

export class GoogleSessionDto {
  /** The single-use handoff code the callback put on the redirect. */
  @IsNotEmpty()
  @IsString()
  @MaxLength(128)
  code: string;
}
