import { Injectable, Logger } from '@nestjs/common';
import type { PaymentProvider } from './payment-provider.port';

/**
 * Where adapters register themselves, so adding a provider never edits a
 * central constructor. An adapter module provides the adapter and calls
 * `register` from `onModuleInit`; a module that is not imported (the mock in
 * production) simply never registers.
 */
@Injectable()
export class PaymentProviderRegistry {
  private readonly logger = new Logger(PaymentProviderRegistry.name);
  private readonly byKey = new Map<string, PaymentProvider>();

  register(provider: PaymentProvider): void {
    if (this.byKey.has(provider.key)) {
      throw new Error(`Payment provider "${provider.key}" registered twice`);
    }
    this.byKey.set(provider.key, provider);
    this.logger.log(
      `Registered payment provider "${
        provider.key
      }" for ${provider.methods.join(', ')}`,
    );
  }

  get(key: string): PaymentProvider | undefined {
    return this.byKey.get(key);
  }

  /** The available provider serving `method` in `currencyCode`, if any. */
  forMethod(method: string, currencyCode: string): PaymentProvider | undefined {
    for (const provider of this.byKey.values()) {
      if (
        provider.methods.includes(method) &&
        provider.supportedCurrencies.includes(currencyCode) &&
        provider.isAvailable()
      ) {
        return provider;
      }
    }
    return undefined;
  }
}
