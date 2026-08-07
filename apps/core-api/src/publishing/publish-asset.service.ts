import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { S3StorageService } from 'src/storage/s3-storage.service';
import {
  PUBLISH_ASSET_FOLDER,
  PUBLISH_ASSET_MAX_BYTES,
  PUBLISH_ASSET_MIME_TYPES,
} from './publishing.constants';

export interface StoredAsset {
  /** Public URL handed to Meta as `image_url`. */
  url: string;
  /** Storage key behind that URL. */
  key: string;
}

const EXTENSION_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
};

/**
 * Stores the image a planned post will publish.
 *
 * Meta does not accept an upload — it **fetches** the media itself from a
 * publicly reachable URL. So this returns a URL, not bytes, and whether that
 * URL is reachable from Meta's fetchers is an environment question (deployment
 * owns it), not a code one. What this service owns is that the object exists,
 * is an image Instagram will take, and is addressable.
 */
@Injectable()
export class PublishAssetService {
  private readonly logger = new Logger(PublishAssetService.name);

  constructor(private readonly storage: S3StorageService) {}

  async store(
    file: Express.Multer.File,
    agencyId: number,
  ): Promise<StoredAsset> {
    if (!file?.buffer?.length) {
      throw new BadRequestException('تصویری برای پست انتخاب نشده است.');
    }

    if (!PUBLISH_ASSET_MIME_TYPES.includes(file.mimetype)) {
      throw new BadRequestException(
        'فقط تصویر JPG یا PNG قابل انتشار در اینستاگرام است.',
      );
    }

    if (file.size > PUBLISH_ASSET_MAX_BYTES) {
      throw new BadRequestException(
        `حجم تصویر باید کمتر از ${Math.round(
          PUBLISH_ASSET_MAX_BYTES / (1024 * 1024),
        )} مگابایت باشد.`,
      );
    }

    // The agency id is in the key, not just the row, so an object can always be
    // traced back to its owner without a database lookup.
    const folder = `${PUBLISH_ASSET_FOLDER}/agency-${agencyId}`;
    const filename = `${randomUUID()}.${EXTENSION_BY_MIME[file.mimetype]}`;

    const url = await this.storage.uploadBuffer(
      file.buffer,
      filename,
      file.mimetype,
      folder,
    );

    this.logger.log(`Stored publish asset ${folder}/${filename}`);

    return { url, key: `${folder}/${filename}` };
  }

  /**
   * Best-effort cleanup when a planned post is discarded. Never throws: losing
   * an orphaned object costs storage, failing the delete would cost the agency
   * their intended action.
   */
  async discard(key: string): Promise<void> {
    try {
      await this.storage.deleteObject(key);
    } catch (err) {
      this.logger.warn(
        `Could not delete publish asset ${key}: ${(err as Error).message}`,
      );
    }
  }
}
