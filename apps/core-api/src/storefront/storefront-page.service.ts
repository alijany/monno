import { EntityManager } from '@mikro-orm/core';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { CodedBadRequestException } from 'src/libs/error/error.exception.coded';
import { AppLocale, resolveLocale } from 'src/libs/i18n/i18n.constants';
import { PartnerEntity } from 'src/partner/partner.entity';
import { PartnerService } from 'src/partner/partner.service';
import { S3StorageService } from 'src/storage/s3-storage.service';
import { UserEntity } from 'src/user/user.entity';
import {
  MyStorefrontPage,
  SetStorefrontThemeDto,
} from './dtos/storefront-page.dto';
import { StorefrontPageEntity } from './storefront-page.entity';
import {
  buildStorefrontTemplate,
  DEFAULT_STOREFRONT_TEMPLATE,
  StorefrontTemplateId,
} from './storefront-page.templates';
import {
  DEFAULT_STOREFRONT_THEME,
  imageKeyOwner,
  logoKeyOwner,
  STOREFRONT_IMAGE_FOLDER,
  STOREFRONT_LOGO_FOLDER,
  StorefrontPageData,
  StorefrontPageRoot,
  validateStorefrontPage,
} from './storefront-page.validator';

export const STOREFRONT_LOGO_MAX_BYTES = 1024 * 1024;
/** A wide photo needs more room than a logo; still small enough for a phone. */
export const STOREFRONT_HERO_IMAGE_MAX_BYTES = 3 * 1024 * 1024;

/**
 * Accepted logo and photo formats, recognised by their leading bytes rather
 * than by the declared content type, which is whatever the client said.
 */
const IMAGE_SIGNATURES: {
  mime: string;
  ext: string;
  test: (b: Buffer) => boolean;
}[] = [
  {
    mime: 'image/png',
    ext: 'png',
    test: (b) =>
      b
        .subarray(0, 8)
        .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  },
  {
    mime: 'image/jpeg',
    ext: 'jpg',
    test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  },
  {
    mime: 'image/webp',
    ext: 'webp',
    test: (b) =>
      b.subarray(0, 4).toString('latin1') === 'RIFF' &&
      b.subarray(8, 12).toString('latin1') === 'WEBP',
  },
];

/**
 * An approved partner's own storefront page (E10-6): the editor's draft
 * (brief 031), publishing it, and the settings page's template, theme and
 * logo. Every write goes through `validateStorefrontPage()`; nothing else
 * writes `publishedData` or `draftData`.
 *
 * Template, theme and logo changes edit the draft while one exists, so they
 * never publish half of someone's unpublished work; otherwise they publish at
 * once, as before the editor existed.
 *
 * The partner is always the session user's, through `requireApproved` — no
 * route names a partner, so no route can reach someone else's page.
 */
@Injectable()
export class StorefrontPageService {
  private readonly logger = new Logger(StorefrontPageService.name);

  constructor(
    private readonly em: EntityManager,
    private readonly partners: PartnerService,
    private readonly storage: S3StorageService,
    private readonly config: ConfigService,
  ) {}

  async mine(user: UserEntity, language?: string): Promise<MyStorefrontPage> {
    const partner = await this.partners.requireApproved(user);
    const row = await this.find(partner);
    return this.present(partner, row, resolveLocale(language));
  }

  /** Validates and stores the editor's work without publishing it. */
  async saveDraft(
    user: UserEntity,
    data: unknown,
    language?: string,
  ): Promise<MyStorefrontPage> {
    const partner = await this.partners.requireApproved(user);
    const row = await this.find(partner);
    const saved = await this.write(partner, user, row, data, 'draft');
    return this.present(partner, saved, resolveLocale(language));
  }

  /**
   * Makes the draft the live page. The draft is validated again: it was
   * accepted when saved, but the rules may have tightened since.
   */
  async publishDraft(
    user: UserEntity,
    language?: string,
  ): Promise<MyStorefrontPage> {
    const partner = await this.partners.requireApproved(user);
    const row = await this.find(partner);
    if (!row?.draftData) {
      throw new CodedBadRequestException(
        'storefront.draft.missing',
        'There are no unpublished changes to publish.',
      );
    }
    const saved = await this.write(
      partner,
      user,
      row,
      row.draftData,
      'published',
    );
    return this.present(partner, saved, resolveLocale(language));
  }

  /** Drops the draft; the published page, or the default, is what remains. */
  async discardDraft(
    user: UserEntity,
    language?: string,
  ): Promise<MyStorefrontPage> {
    const partner = await this.partners.requireApproved(user);
    const row = await this.find(partner);
    if (row?.draftData) {
      const before = assetKeys(row);
      row.draftData = null;
      row.draftUpdatedAt = null;
      await this.em.flush();
      await this.discardUnusedAssets(before, row, partner.id);
    }
    return this.present(partner, row, resolveLocale(language));
  }

  /**
   * Replaces the page with a template; the theme, logo and the first cover
   * photo are kept.
   */
  async applyTemplate(
    user: UserEntity,
    templateId: StorefrontTemplateId,
    language?: string,
  ): Promise<MyStorefrontPage> {
    const partner = await this.partners.requireApproved(user);
    const locale = resolveLocale(language);
    const row = await this.find(partner);
    const page = current(row);
    const root = page?.root.props ?? defaultRoot();
    const heroImage = page ? heroImageKeys(page)[0] : undefined;

    const saved = await this.write(
      partner,
      user,
      row,
      buildStorefrontTemplate(templateId, locale, partner, root, heroImage),
      target(row),
    );
    return this.present(partner, saved, locale);
  }

  /**
   * Replaces the root props. A partner still on the default template gets it
   * saved, in the request's language, with the new theme.
   */
  async setTheme(
    user: UserEntity,
    dto: SetStorefrontThemeDto,
  ): Promise<MyStorefrontPage> {
    const partner = await this.partners.requireApproved(user);
    const locale = resolveLocale(dto.language);
    const row = await this.find(partner);
    const page = current(row) ?? defaultPage(partner, locale);

    const root: StorefrontPageRoot = { theme: dto.theme };
    if (dto.logoAssetKey) root.logoAssetKey = dto.logoAssetKey;
    if (dto.brandColor) root.brandColor = dto.brandColor;

    const saved = await this.write(
      partner,
      user,
      row,
      { ...page, root: { props: root } },
      target(row),
    );
    return this.present(partner, saved, locale);
  }

  /**
   * Stores a logo and puts it on the page — the draft while one exists, else
   * the live page. Everything is checked before the upload, so a refused file
   * never becomes an object; a logo nothing uses any more is removed after.
   */
  async uploadLogo(
    user: UserEntity,
    file: Express.Multer.File | undefined,
    language?: string,
  ): Promise<MyStorefrontPage> {
    const partner = await this.partners.requireApproved(user);
    const format = checkImage(
      file,
      STOREFRONT_LOGO_MAX_BYTES,
      'storefront.logo',
    );

    const locale = resolveLocale(language);
    const row = await this.find(partner);
    const page = current(row) ?? defaultPage(partner, locale);

    const folder = `${STOREFRONT_LOGO_FOLDER}/partner-${partner.id}`;
    const filename = `${randomUUID()}.${format.ext}`;
    await this.storage.uploadBuffer(file.buffer, filename, format.mime, folder);
    this.logger.log(`Stored storefront logo ${folder}/${filename}`);

    const saved = await this.write(
      partner,
      user,
      row,
      {
        ...page,
        root: {
          props: { ...page.root.props, logoAssetKey: `${folder}/${filename}` },
        },
      },
      target(row),
    );
    return this.present(partner, saved, locale);
  }

  /**
   * Stores a photo and puts it behind Hero block `blockId` of the page the
   * settings edit (the draft while one exists). The block is found before the
   * upload, so a photo for a block that is not there never becomes an object;
   * the photo it replaces is removed once nothing uses it.
   */
  async uploadHeroImage(
    user: UserEntity,
    file: Express.Multer.File | undefined,
    blockId: string,
    language?: string,
  ): Promise<MyStorefrontPage> {
    const partner = await this.partners.requireApproved(user);
    const format = checkImage(
      file,
      STOREFRONT_HERO_IMAGE_MAX_BYTES,
      'storefront.hero_image',
    );

    const locale = resolveLocale(language);
    const row = await this.find(partner);
    const page = current(row) ?? defaultPage(partner, locale);
    requireHero(page, blockId);

    const folder = `${STOREFRONT_IMAGE_FOLDER}/partner-${partner.id}`;
    const filename = `${randomUUID()}.${format.ext}`;
    await this.storage.uploadBuffer(file.buffer, filename, format.mime, folder);
    this.logger.log(`Stored storefront hero photo ${folder}/${filename}`);

    const saved = await this.write(
      partner,
      user,
      row,
      withHeroImage(page, blockId, `${folder}/${filename}`),
      target(row),
    );
    return this.present(partner, saved, locale);
  }

  /** Takes the photo off Hero block `blockId`; the block keeps its text. */
  async removeHeroImage(
    user: UserEntity,
    blockId: string,
    language?: string,
  ): Promise<MyStorefrontPage> {
    const partner = await this.partners.requireApproved(user);
    const locale = resolveLocale(language);
    const row = await this.find(partner);
    const page = current(row) ?? defaultPage(partner, locale);
    requireHero(page, blockId);

    const saved = await this.write(
      partner,
      user,
      row,
      withHeroImage(page, blockId, undefined),
      target(row),
    );
    return this.present(partner, saved, locale);
  }

  /** What the public storefront renders: the published page or the default. */
  async publicPage(
    partner: PartnerEntity,
    language: AppLocale,
  ): Promise<{
    page: StorefrontPageData;
    logoUrl: string | null;
    imageUrls: Record<string, string>;
  }> {
    const row = await this.find(partner);
    const page = row?.publishedData ?? defaultPage(partner, language);
    return {
      page,
      logoUrl: this.logoUrl(page),
      imageUrls: this.imageUrls([page]),
    };
  }

  private find(partner: PartnerEntity) {
    return this.em.findOne(StorefrontPageEntity, { partner: partner.id });
  }

  /**
   * Validates `data` and stores it as the draft or as the published page.
   * Publishing clears the draft: what was unpublished is now live.
   */
  private async write(
    partner: PartnerEntity,
    user: UserEntity,
    existing: StorefrontPageEntity | null,
    data: unknown,
    into: 'draft' | 'published',
  ): Promise<StorefrontPageEntity> {
    const clean = validateStorefrontPage(data, { partnerId: partner.id });
    const now = new Date();
    const before = existing ? assetKeys(existing) : new Set<string>();

    const row = existing ?? this.em.create(StorefrontPageEntity, { partner });
    if (into === 'draft') {
      row.draftData = clean;
      row.draftUpdatedAt = now;
    } else {
      row.publishedData = clean;
      row.publishedAt = now;
      row.publishedBy = this.em.getReference(UserEntity, user.id);
      row.version += 1;
      row.draftData = null;
      row.draftUpdatedAt = null;
    }
    await this.em.persistAndFlush(row);

    await this.discardUnusedAssets(before, row, partner.id);
    return row;
  }

  private present(
    partner: PartnerEntity,
    row: StorefrontPageEntity | null,
    locale: AppLocale,
  ): MyStorefrontPage {
    const page = row?.publishedData ?? defaultPage(partner, locale);
    const draft = row?.draftData ?? null;
    return {
      page,
      saved: !!row?.publishedData,
      version: row?.publishedData ? row.version : null,
      publishedAt: row?.publishedAt?.toISOString() ?? null,
      logoUrl: this.logoUrl(page),
      draftData: draft,
      draftUpdatedAt: row?.draftUpdatedAt?.toISOString() ?? null,
      draftLogoUrl: draft ? this.logoUrl(draft) : null,
      imageUrls: this.imageUrls(draft ? [page, draft] : [page]),
    };
  }

  private logoUrl(page: StorefrontPageData): string | null {
    const key = page.root.props.logoAssetKey;
    return key ? this.assetUrl(key) : null;
  }

  /** The public address of every hero photo the pages use, by key. */
  private imageUrls(pages: StorefrontPageData[]): Record<string, string> {
    const urls: Record<string, string> = {};
    for (const key of pages.flatMap(heroImageKeys))
      urls[key] = this.assetUrl(key);
    return urls;
  }

  /**
   * The public address of a stored object. Built the way
   * `S3StorageService.uploadBuffer` builds the URL it returns, because the
   * page stores the key, not a URL that would go stale with the domain.
   */
  private assetUrl(key: string): string {
    const bucket = this.config.get<string>('S3_BUCKET_NAME');
    const domain = this.config.get<string>('S3_DOMAIN');
    if (domain) return `${domain}/${bucket}/${key}`;
    const region = this.config.get<string>('S3_REGION');
    return `https://${bucket}.s3.${region}.amazonaws.com/${key}`;
  }

  /**
   * Deletes the logos and hero photos in `before` that neither the published
   * page nor the draft uses now. Best effort, and only keys in this partner's
   * own folders.
   */
  private async discardUnusedAssets(
    before: Set<string>,
    row: StorefrontPageEntity,
    partnerId: number,
  ): Promise<void> {
    const inUse = assetKeys(row);
    for (const key of before) {
      if (inUse.has(key)) continue;
      if ((logoKeyOwner(key) ?? imageKeyOwner(key)) !== partnerId) continue;
      try {
        await this.storage.deleteObject(key);
      } catch (error) {
        this.logger.warn(
          `Could not delete storefront asset ${key}: ${
            (error as Error).message
          }`,
        );
      }
    }
  }
}

/** The page a settings change edits: the draft while one exists. */
function current(row: StorefrontPageEntity | null): StorefrontPageData | null {
  return row?.draftData ?? row?.publishedData ?? null;
}

function target(row: StorefrontPageEntity | null): 'draft' | 'published' {
  return row?.draftData ? 'draft' : 'published';
}

/** The logo and hero photo keys a row's published page and draft refer to. */
function assetKeys(row: StorefrontPageEntity): Set<string> {
  const keys = new Set<string>();
  for (const page of [row.publishedData, row.draftData]) {
    if (!page) continue;
    const logo = page.root.props.logoAssetKey;
    if (logo) keys.add(logo);
    for (const key of heroImageKeys(page)) keys.add(key);
  }
  return keys;
}

function heroImageKeys(page: StorefrontPageData): string[] {
  return page.content.flatMap((block) =>
    block.type === 'Hero' && block.props.imageAssetKey
      ? [block.props.imageAssetKey]
      : [],
  );
}

/** Refuses a block id that is not a Hero on `page`. */
function requireHero(page: StorefrontPageData, blockId: string): void {
  const found = page.content.some(
    (block) => block.type === 'Hero' && block.props.id === blockId,
  );
  if (!found) {
    throw new CodedBadRequestException(
      'storefront.hero_image.no_block',
      'That header section is no longer on the page.',
    );
  }
}

/** `page` with Hero `blockId`'s photo set to `key`, or removed when absent. */
function withHeroImage(
  page: StorefrontPageData,
  blockId: string,
  key: string | undefined,
): StorefrontPageData {
  return {
    ...page,
    content: page.content.map((block) => {
      if (block.type !== 'Hero' || block.props.id !== blockId) return block;
      const props = { ...block.props };
      delete props.imageAssetKey;
      if (key) props.imageAssetKey = key;
      return { ...block, props };
    }),
  };
}

function defaultRoot(): StorefrontPageRoot {
  return { theme: DEFAULT_STOREFRONT_THEME };
}

/** The page a partner without a saved one is shown, filled with their name. */
function defaultPage(
  partner: PartnerEntity,
  locale: AppLocale,
): StorefrontPageData {
  return buildStorefrontTemplate(
    DEFAULT_STOREFRONT_TEMPLATE,
    locale,
    partner,
    defaultRoot(),
  );
}

/**
 * Checks an uploaded logo or hero photo; `codes` prefixes the error codes,
 * so each upload reports its own limit.
 */
function checkImage(
  file: Express.Multer.File | undefined,
  maxBytes: number,
  codes: 'storefront.logo' | 'storefront.hero_image',
) {
  if (!file?.buffer?.length) {
    throw new CodedBadRequestException(
      `${codes}.missing`,
      'No image was selected.',
    );
  }
  const megabytes = maxBytes / (1024 * 1024);
  // Multer's limit normally refuses first (`UploadTooLargeFilter`); this
  // catches anything that slipped past it.
  if (file.buffer.length > maxBytes) {
    throw new CodedBadRequestException(
      `${codes}.too_large`,
      `Image size must be under ${megabytes} MB.`,
      { megabytes },
    );
  }
  const format = IMAGE_SIGNATURES.find((sig) => sig.test(file.buffer));
  if (!format) {
    throw new CodedBadRequestException(
      `${codes}.invalid_type`,
      'Only PNG, JPG or WebP images can be uploaded.',
    );
  }
  return format;
}
