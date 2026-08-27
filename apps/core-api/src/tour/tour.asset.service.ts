import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { S3StorageService } from 'src/storage/s3-storage.service';
import {
  TOUR_IMAGE_FOLDER,
  TOUR_IMAGE_MAX_BYTES,
  TOUR_IMAGE_MIME_TYPES,
} from './tour.constants';
import { CodedBadRequestException } from 'src/libs/error/error.exception.coded';

const EXTENSION_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

/**
 * Photos an agency uploads for a tour it entered by hand (E4-4).
 *
 * Kept separate from `PublishAssetService` rather than merged with it: that one
 * exists to satisfy Meta, which *fetches* the media itself and takes only
 * JPEG/PNG, and its wording and cleanup semantics follow from that. These
 * images are served by our own listing. The two look alike today and would have
 * drifted apart the first time either platform changed its mind.
 *
 * Crawled tours never reach here — their `images` come from the agency's own
 * site and are rewritten on every crawl, so an upload would be silently
 * reverted (`tour.me.controller.ts` refuses it).
 */
@Injectable()
export class TourAssetService {
  private readonly logger = new Logger(TourAssetService.name);

  constructor(private readonly storage: S3StorageService) {}

  /** Validates and stores one image, returning its public URL. */
  async store(file: Express.Multer.File, agencyId: number): Promise<string> {
    return this.storeBytes(file?.buffer, file?.mimetype, agencyId);
  }

  /** Shared validation and storage core for uploads and crawled images. */
  async storeBytes(
    buffer: Buffer | undefined,
    mimetype: string | undefined,
    agencyId: number,
  ): Promise<string> {
    if (!buffer?.length) {
      throw new CodedBadRequestException(
        'tour.image.missing',
        'No image was selected.',
      );
    }

    if (!mimetype || !TOUR_IMAGE_MIME_TYPES.includes(mimetype)) {
      throw new CodedBadRequestException(
        'tour.image.invalid_type',
        'Only JPG, PNG or WebP images can be uploaded.',
      );
    }

    // Multer's own limit aborts the stream, but a request that slipped past it
    // (a wrong limit, a future caller) must not become a stored object.
    if (buffer.length > TOUR_IMAGE_MAX_BYTES) {
      throw new CodedBadRequestException(
        'tour.image.too_large',
        `Image size must be under ${Math.round(
          TOUR_IMAGE_MAX_BYTES / (1024 * 1024),
        )} MB.`,
        { megabytes: Math.round(TOUR_IMAGE_MAX_BYTES / (1024 * 1024)) },
      );
    }

    const folder = `${TOUR_IMAGE_FOLDER}/agency-${agencyId}`;
    const filename = `${randomUUID()}.${EXTENSION_BY_MIME[mimetype]}`;
    const url = await this.storage.uploadBuffer(
      buffer,
      filename,
      mimetype,
      folder,
    );

    this.logger.log(`Stored tour image ${folder}/${filename}`);
    return url;
  }

  /**
   * Best-effort removal of an image the agency dropped. Never throws: an
   * orphaned object costs storage, a failed request costs the agency the action
   * they asked for — and the row has already stopped referencing it.
   */
  async discard(url: string, agencyId: number): Promise<void> {
    const key = this.ownedKey(url, agencyId);
    if (!key) {
      // A URL outside this agency's folder is either not ours (a crawled
      // tour's hotlink) or an attempt to name someone else's object. Dropping
      // the reference is right either way; deleting the object is not.
      this.logger.warn(`Refusing to delete a non-owned tour image: ${url}`);
      return;
    }

    try {
      await this.storage.deleteObject(key);
    } catch (error) {
      this.logger.warn(
        `Could not delete tour image ${key}: ${(error as Error).message}`,
      );
    }
  }

  /**
   * The storage key behind a URL, **only** when it sits in this agency's own
   * folder. Derived from the key layout rather than from the configured public
   * base, so a domain change can't silently widen what a delete may reach.
   */
  private ownedKey(url: string, agencyId: number): string | null {
    const marker = `/${TOUR_IMAGE_FOLDER}/agency-${agencyId}/`;
    const at = url.indexOf(marker);
    if (at === -1) return null;

    const key = url.slice(at + 1).split(/[?#]/)[0];
    // The tail is a UUID + extension we generated; anything else is not a key
    // we wrote, and traversal has no business in one.
    return /^[\w./-]+$/.test(key) && !key.includes('..') ? key : null;
  }
}
