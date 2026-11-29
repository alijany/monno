import { EntityManager } from '@mikro-orm/core';
import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { CURRENCY_EXPONENTS } from '../../payment.constants';
import { PaymentConfig } from '../../payment.config';
import type {
  ExpectedPayment,
  ParsedProviderEvent,
  PaymentProvider,
  ProviderAction,
  ProviderEventRequest,
  ProviderPaymentRefs,
  ProviderVerification,
} from '../payment-provider.port';
import { PaymentProviderRegistry } from '../payment-provider.registry';
import {
  MockGatewayPurchaseEntity,
  MockPurchaseStatus,
} from './mock-gateway-purchase.entity';

export const MOCK_PROVIDER_KEY = 'mock';
export const MOCK_ACCOUNT_KEY = 'mock-merchant';

/** A provider timeout, as the adapter of a real gateway would raise it. */
export class MockGatewayTimeoutError extends Error {
  constructor() {
    super('mock gateway timed out');
    this.name = 'MockGatewayTimeoutError';
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * A gateway for development and tests, never registered in production. Its
 * purchases live in `mock_gateway_purchase`, its payment page is
 * `GET /payments/mock-gateway/:attemptPublicId`, and `verify`/`inquire` read
 * that table — so a forged event cannot settle anything the page did not.
 *
 * Optional delays: `MOCK_GATEWAY_DELAY_MS` slows every call, and a purchase's
 * `pendingTimeouts` makes that many verifications time out first.
 */
@Injectable()
export class MockGatewayProvider implements PaymentProvider, OnModuleInit {
  readonly key = MOCK_PROVIDER_KEY;
  readonly methods = ['mock'] as const;
  readonly supportedCurrencies = Object.keys(CURRENCY_EXPONENTS);
  readonly accountKey = MOCK_ACCOUNT_KEY;

  constructor(
    private readonly em: EntityManager,
    private readonly registry: PaymentProviderRegistry,
    private readonly paymentConfig: PaymentConfig,
    private readonly config: ConfigService,
  ) {}

  onModuleInit() {
    this.registry.register(this);
  }

  isAvailable(): boolean {
    return true;
  }

  async initiate(expected: ExpectedPayment): Promise<ProviderAction> {
    await this.delay();
    const em = this.em.fork();
    const purchase = em.create(MockGatewayPurchaseEntity, {
      reference: `mock_${randomUUID()}`,
      attemptPublicId: expected.attemptPublicId,
      amountMinor: expected.amountMinor,
      currencyCode: expected.currencyCode,
      description: expected.description.slice(0, 255),
      returnUrl: expected.returnUrl,
      status: MockPurchaseStatus.PENDING,
      pendingTimeouts: 0,
    });
    await em.persistAndFlush(purchase);
    return {
      providerPaymentReference: purchase.reference,
      redirectUrl: `${this.paymentConfig.publicApiUrl}/payments/mock-gateway/${expected.attemptPublicId}`,
      expiresAt: new Date(Date.now() + 15 * 60_000),
    };
  }

  verify(refs: ProviderPaymentRefs): Promise<ProviderVerification> {
    return this.answer(refs);
  }

  inquire(refs: ProviderPaymentRefs): Promise<ProviderVerification> {
    return this.answer(refs);
  }

  /** Body `{purchase, event}`, posted by the mock page's buttons. */
  parseEvent(request: ProviderEventRequest): ParsedProviderEvent | null {
    const body = request.body as Record<string, unknown> | undefined;
    const purchase = body?.purchase;
    const event = body?.event;
    if (
      typeof purchase !== 'string' ||
      !/^mock_[0-9a-f-]{36}$/.test(purchase) ||
      (event !== 'succeeded' && event !== 'failed')
    ) {
      return null;
    }
    return {
      providerAccountKey: MOCK_ACCOUNT_KEY,
      providerEventKey: `${purchase}:${event}`,
      providerPaymentReference: purchase,
      payloadSanitized: { purchase, event },
    };
  }

  private async answer(
    refs: ProviderPaymentRefs,
  ): Promise<ProviderVerification> {
    await this.delay();
    const em = this.em.fork();
    const purchase = await em.findOne(
      MockGatewayPurchaseEntity,
      refs.providerPaymentReference
        ? { reference: refs.providerPaymentReference }
        : { attemptPublicId: refs.attemptPublicId },
    );
    if (!purchase) return { outcome: 'not_found' };

    if (purchase.pendingTimeouts > 0) {
      purchase.pendingTimeouts -= 1;
      await em.flush();
      throw new MockGatewayTimeoutError();
    }

    switch (purchase.status) {
      case MockPurchaseStatus.SUCCEEDED:
        return {
          outcome: 'succeeded',
          amountMinor: purchase.collectedAmountMinor ?? purchase.amountMinor,
          currencyCode: purchase.currencyCode,
          providerPaymentReference: purchase.reference,
          providerAccountKey: MOCK_ACCOUNT_KEY,
          providerSettlementReference: `settle_${purchase.reference}`,
          occurredAt: purchase.updated_at,
        };
      case MockPurchaseStatus.FAILED:
        return { outcome: 'failed', failureCode: 'declined' };
      case MockPurchaseStatus.ABANDONED:
        return { outcome: 'failed', failureCode: 'abandoned' };
      default:
        return { outcome: 'pending' };
    }
  }

  private async delay() {
    const ms = Number(this.config.get('MOCK_GATEWAY_DELAY_MS') ?? 0);
    if (ms > 0) await sleep(ms);
  }
}
