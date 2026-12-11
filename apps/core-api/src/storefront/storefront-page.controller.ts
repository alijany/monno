import {
  Body,
  Controller,
  Delete,
  Get,
  Patch,
  Post,
  Put,
  Query,
  UploadedFile,
  UseFilters,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { UploadTooLargeFilter } from 'src/libs/error/error.filter.upload-limit';
import { validationPipes } from 'src/libs/error/error.pipe.validation';
import { UserEntity } from 'src/user/user.entity';
import {
  ApplyStorefrontTemplateDto,
  MyStorefrontPage,
  SaveStorefrontDraftDto,
  SetStorefrontThemeDto,
  StorefrontHeroImageQueryDto,
  StorefrontPageQueryDto,
} from './dtos/storefront-page.dto';
import {
  STOREFRONT_HERO_IMAGE_MAX_BYTES,
  STOREFRONT_LOGO_MAX_BYTES,
  StorefrontPageService,
} from './storefront-page.service';

/**
 * An approved partner's storefront page (E10-6). Like every `partners/me`
 * route the partner comes from the session user and nothing here takes a
 * partner id; the service answers 403 `partner.not_approved` to anyone else.
 * The editor (brief 031) saves a draft and publishes it; template, theme and
 * logo changes edit that draft while one exists and publish otherwise.
 *
 * `validationPipes`, not `formPipes`: these bodies are a template id, a
 * preset, an asset key and a page document. The document's copy is typed by
 * a person, but numeral normalisation must not rewrite it — Persian digits in
 * a FAQ answer are content.
 */
@Controller('partners/me/storefront-page')
@UseGuards(JwtAuthGuard)
export class StorefrontPageController {
  constructor(private readonly pages: StorefrontPageService) {}

  @Get()
  get(
    @CurrentUser() user: UserEntity,
    @Query(...validationPipes) query: StorefrontPageQueryDto,
  ): Promise<MyStorefrontPage> {
    return this.pages.mine(user, query.language);
  }

  @Put('draft')
  saveDraft(
    @CurrentUser() user: UserEntity,
    @Body(...validationPipes) dto: SaveStorefrontDraftDto,
  ): Promise<MyStorefrontPage> {
    return this.pages.saveDraft(user, dto.data, dto.language);
  }

  @Delete('draft')
  discardDraft(
    @CurrentUser() user: UserEntity,
    @Query(...validationPipes) query: StorefrontPageQueryDto,
  ): Promise<MyStorefrontPage> {
    return this.pages.discardDraft(user, query.language);
  }

  @Post('publish')
  publish(
    @CurrentUser() user: UserEntity,
    @Query(...validationPipes) query: StorefrontPageQueryDto,
  ): Promise<MyStorefrontPage> {
    return this.pages.publishDraft(user, query.language);
  }

  @Put('template')
  applyTemplate(
    @CurrentUser() user: UserEntity,
    @Body(...validationPipes) dto: ApplyStorefrontTemplateDto,
  ): Promise<MyStorefrontPage> {
    return this.pages.applyTemplate(user, dto.templateId, dto.language);
  }

  @Patch('theme')
  setTheme(
    @CurrentUser() user: UserEntity,
    @Body(...validationPipes) dto: SetStorefrontThemeDto,
  ): Promise<MyStorefrontPage> {
    return this.pages.setTheme(user, dto);
  }

  /** Multipart, like tour images: `file`, plus `language` as a query. */
  @Post('logo')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: STOREFRONT_LOGO_MAX_BYTES },
    }),
  )
  @UseFilters(
    new UploadTooLargeFilter(
      'storefront.logo.too_large',
      STOREFRONT_LOGO_MAX_BYTES,
    ),
  )
  uploadLogo(
    @CurrentUser() user: UserEntity,
    @UploadedFile() file: Express.Multer.File,
    @Query(...validationPipes) query: StorefrontPageQueryDto,
  ): Promise<MyStorefrontPage> {
    return this.pages.uploadLogo(user, file, query.language);
  }

  /** Multipart `file`; `blockId` names the Hero block it goes behind. */
  @Post('hero-image')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: STOREFRONT_HERO_IMAGE_MAX_BYTES },
    }),
  )
  @UseFilters(
    new UploadTooLargeFilter(
      'storefront.hero_image.too_large',
      STOREFRONT_HERO_IMAGE_MAX_BYTES,
    ),
  )
  uploadHeroImage(
    @CurrentUser() user: UserEntity,
    @UploadedFile() file: Express.Multer.File,
    @Query(...validationPipes) query: StorefrontHeroImageQueryDto,
  ): Promise<MyStorefrontPage> {
    return this.pages.uploadHeroImage(
      user,
      file,
      query.blockId,
      query.language,
    );
  }

  @Delete('hero-image')
  removeHeroImage(
    @CurrentUser() user: UserEntity,
    @Query(...validationPipes) query: StorefrontHeroImageQueryDto,
  ): Promise<MyStorefrontPage> {
    return this.pages.removeHeroImage(user, query.blockId, query.language);
  }
}
