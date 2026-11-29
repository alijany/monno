import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/**
 * The absolute addresses providers need. Configuration, never the request's
 * Host header: a callback URL built from a header is whatever the caller
 * claimed it was.
 */
@Injectable()
export class PaymentConfig {
  constructor(private readonly config: ConfigService) {}

  /** Public base of this API, e.g. `https://example.com/api/v1`. */
  get publicApiUrl(): string {
    return (
      this.config.get<string>('PAYMENT_PUBLIC_API_URL') ??
      'http://localhost:4000/api/v1'
    ).replace(/\/+$/, '');
  }

  /**
   * Origin of the PWA for the browser return redirect. Empty keeps the
   * redirect relative, which is right when the PWA and the API share a host.
   */
  get appPublicUrl(): string {
    return (this.config.get<string>('APP_PUBLIC_URL') ?? '').replace(
      /\/+$/,
      '',
    );
  }

  returnUrl(attemptPublicId: string): string {
    return `${this.publicApiUrl}/payments/return/${attemptPublicId}`;
  }

  eventUrl(providerKey: string): string {
    return `${this.publicApiUrl}/payment-provider-events/${providerKey}`;
  }

  attemptPageUrl(attemptPublicId: string): string {
    return `${this.appPublicUrl}/payments/attempts/${attemptPublicId}`;
  }
}
