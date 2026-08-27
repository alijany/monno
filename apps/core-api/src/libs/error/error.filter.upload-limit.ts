import {
  ArgumentsHost,
  Catch,
  HttpException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { CodedBadRequestException } from './error.exception.coded';
import { CodedExceptionFilter } from './error.filter.coded';

/**
 * Gives multer's size refusal the same code the service-level check would have.
 *
 * `FileInterceptor`'s `limits.fileSize` aborts the stream before the handler
 * runs, and Nest turns that into a bare `PayloadTooLargeException('File too
 * large')`. That is the *normal* path for an oversized upload — the coded
 * `*.image.too_large` check in the service only ever sees files that fit — so
 * without this the common case is the untranslatable one.
 *
 * Constructed per route rather than injected, because the code and the limit
 * belong to the route: `@UseFilters(new UploadTooLargeFilter(code, maxBytes))`.
 */
@Catch(PayloadTooLargeException)
export class UploadTooLargeFilter extends CodedExceptionFilter {
  constructor(
    private readonly code: string,
    private readonly maxBytes: number,
  ) {
    super();
  }

  catch(_exception: HttpException, host: ArgumentsHost): void {
    const megabytes = Math.round(this.maxBytes / (1024 * 1024));

    // Deliberately a 400, not the 413 multer produced: this is the same refusal
    // the service raises for the same reason, and a client should not have to
    // tell the two apart.
    super.catch(
      new CodedBadRequestException(
        this.code,
        `Image size must be under ${megabytes} MB.`,
        { megabytes },
      ),
      host,
    );
  }
}
