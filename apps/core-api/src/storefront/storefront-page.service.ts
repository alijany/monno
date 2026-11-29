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
  logoKeyOwner,
  STOREFRONT_LOGO_FOLDER,
  StorefrontPageData,
  StorefrontPageRoot,
  validateStorefrontPage,
} from './storefront-page.validator';

export const STOREFRONT_LOGO_MAX_BYTES = 1024 * 1024;

/**
 * Accepted logo formats, recognised by their leading bytes rather than by the
 * declared content type, which is whatever the client said.
 */
const LOGO_SIGNATURES: {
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
      const before = logoKeys(row);
      row.draftData = null;
      row.draftUpdatedAt = null;
      await this.em.flush();
      await this.discardUnusedLogos(before, row, partner.id);
    }
    return this.present(partner, row, resolveLocale(language));
  }

  /** Replaces the page with a template; the theme and logo are kept. */
  async applyTemplate(
    user: UserEntity,
    templateId: StorefrontTemplateId,
    language?: string,
  ): Promise<MyStorefrontPage> {
    const partner = await this.partners.requireApproved(user);
    const locale = resolveLocale(language);
    const row = await this.find(partner);
    const root = current(row)?.root.props ?? defaultRoot();

    const saved = await this.write(
      partner,
      user,
      row,
      buildStorefrontTemplate(templateId, locale, partner, root),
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
    const format = checkLogo(file);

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

  /** What the public storefront renders: the published page or the default. */
  async publicPage(
    partner: PartnerEntity,
    language: AppLocale,
  ): Promise<{ page: StorefrontPageData; logoUrl: string | null }> {
    const row = await this.find(partner);
    const page = row?.publishedData ?? defaultPage(partner, language);
    return { page, logoUrl: this.logoUrl(page) };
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
    const before = existing ? logoKeys(existing) : new Set<string>();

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

    await this.discardUnusedLogos(before, row, partner.id);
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
    };
  }

  /**
   * The public address of the page's logo. Built the way
   * `S3StorageService.uploadBuffer` builds the URL it returns, because the
   * page stores the key, not a URL that would go stale with the domain.
   */
  private logoUrl(page: StorefrontPageData): string | null {
    const key = page.root.props.logoAssetKey;
    if (!key) return null;
    const bucket = this.config.get<string>('S3_BUCKET_NAME');
    const domain = this.config.get<string>('S3_DOMAIN');
    if (domain) return `${domain}/${bucket}/${key}`;
    const region = this.config.get<string>('S3_REGION');
    return `https://${bucket}.s3.${region}.amazonaws.com/${key}`;
  }

  /**
   * Deletes the logos in `before` that neither the published page nor the
   * draft uses now. Best effort, and only keys in this partner's own folder.
   */
  private async discardUnusedLogos(
    before: Set<string>,
    row: StorefrontPageEntity,
    partnerId: number,
  ): Promise<void> {
    const inUse = logoKeys(row);
    for (const key of before) {
      if (inUse.has(key) || logoKeyOwner(key) !== partnerId) continue;
      try {
        await this.storage.deleteObject(key);
      } catch (error) {
        this.logger.warn(
          `Could not delete storefront logo ${key}: ${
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

/** The logo keys a row's published page and draft refer to. */
function logoKeys(row: StorefrontPageEntity): Set<string> {
  const keys = new Set<string>();
  for (const page of [row.publishedData, row.draftData]) {
    const key = page?.root.props.logoAssetKey;
    if (key) keys.add(key);
  }
  return keys;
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

function checkLogo(file: Express.Multer.File | undefined) {
  if (!file?.buffer?.length) {
    throw new CodedBadRequestException(
      'storefront.logo.missing',
      'No image was selected.',
    );
  }
  // Multer's limit normally refuses first (`UploadTooLargeFilter`); this
  // catches anything that slipped past it.
  if (file.buffer.length > STOREFRONT_LOGO_MAX_BYTES) {
    throw new CodedBadRequestException(
      'storefront.logo.too_large',
      'Image size must be under 1 MB.',
      { megabytes: 1 },
    );
  }
  const format = LOGO_SIGNATURES.find((sig) => sig.test(file.buffer));
  if (!format) {
    throw new CodedBadRequestException(
      'storefront.logo.invalid_type',
      'Only PNG, JPG or WebP images can be uploaded.',
    );
  }
  return format;
}
