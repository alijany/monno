import {
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { AppLocale, SUPPORTED_LOCALES } from 'src/libs/i18n/i18n.constants';
import {
  STOREFRONT_TEMPLATE_IDS,
  StorefrontTemplateId,
} from '../storefront-page.templates';
import {
  STOREFRONT_THEMES,
  StorefrontPageData,
  StorefrontTheme,
} from '../storefront-page.validator';

/**
 * The language a template's placeholder copy is written in. The backend does
 * not negotiate a locale (`i18n.constants.ts`): the PWA sends the one it is
 * rendering. Absent means `fa`.
 */
export class StorefrontPageQueryDto {
  @IsIn(SUPPORTED_LOCALES)
  @IsOptional()
  language?: AppLocale;
}

/** Which Hero block a photo upload or removal is for. */
export class StorefrontHeroImageQueryDto extends StorefrontPageQueryDto {
  @IsString()
  @MaxLength(64)
  @Matches(/^[\w-]+$/)
  blockId: string;
}

export class ApplyStorefrontTemplateDto extends StorefrontPageQueryDto {
  @IsIn(STOREFRONT_TEMPLATE_IDS)
  templateId: StorefrontTemplateId;
}

/**
 * The page's root props, replaced together: an absent `logoAssetKey` means
 * no logo, an absent `brandColor` no remembered brand color. Shape only — `validateStorefrontPage()` decides whether the key is
 * one of this partner's uploads.
 */
export class SetStorefrontThemeDto extends StorefrontPageQueryDto {
  @IsIn(STOREFRONT_THEMES)
  theme: StorefrontTheme;

  @IsString()
  @MaxLength(200)
  @IsOptional()
  logoAssetKey?: string;

  @Matches(/^#[0-9a-fA-F]{6}$/)
  @IsOptional()
  brandColor?: string;
}

/**
 * The editor's page document. Only its presence is checked here:
 * `validateStorefrontPage()` is the one authority on what it may contain.
 */
export class SaveStorefrontDraftDto extends StorefrontPageQueryDto {
  @IsObject()
  data: Record<string, unknown>;
}

/** The owner's view of their storefront page. */
export interface MyStorefrontPage {
  /** The published page, or the default template when none is published. */
  page: StorefrontPageData;
  /** False while visitors still see the default template. */
  saved: boolean;
  version: number | null;
  publishedAt: string | null;
  logoUrl: string | null;
  /** The editor's unpublished work (brief 031), or null when there is none. */
  draftData: StorefrontPageData | null;
  draftUpdatedAt: string | null;
  draftLogoUrl: string | null;
  /** Public URLs of the hero photos the page and draft use, by asset key. */
  imageUrls: Record<string, string>;
}
