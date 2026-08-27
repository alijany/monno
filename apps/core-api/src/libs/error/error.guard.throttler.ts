import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { CodedTooManyRequestsException } from './error.exception.coded';

/**
 * `ThrottlerGuard`, but its refusal carries a code like every other refusal.
 *
 * The stock guard throws `ThrottlerException` with a bare string payload, which
 * `CodedExceptionFilter` can only pass through as `{ statusCode, message }`. A
 * client with no `code` falls back to rendering that string, so the one error
 * every anonymous visitor can trigger — the OTP throttle, the public search —
 * was the one error that could not be translated.
 *
 * Use this in place of `ThrottlerGuard` at every `@UseGuards` site.
 */
@Injectable()
export class CodedThrottlerGuard extends ThrottlerGuard {
  // The base passes the context and the limit detail; neither changes what this
  // refusal says, so the override takes neither.
  protected async throwThrottlingException(): Promise<void> {
    throw new CodedTooManyRequestsException(
      'common.rate_limited',
      'Too many requests. Wait a moment and try again.',
    );
  }
}
