import { randomUUID } from 'crypto';
import request from 'supertest';
import { PayableEntity } from './entities/payable.entity';
import { PaymentAttemptEntity } from './entities/payment-attempt.entity';
import { PaymentEffectEntity } from './entities/payment-effect.entity';
import { PaymentSettlementEntity } from './entities/payment-settlement.entity';
import { ProviderEventEntity } from './entities/provider-event.entity';
import { PayableService } from './payable.service';
import { PaymentEffectService } from './payment-effect.service';
import { PaymentReconcilerService } from './payment-reconciler.service';
import { PaymentSettlementService } from './payment-settlement.service';
import {
  PayableStatus,
  PaymentAttemptStatus,
  PaymentEffectStatus,
  PaymentReviewReason,
  RECONCILE_AFTER_MS,
  SettlementVerificationSource,
} from './payment.constants';
import { ProviderEventService } from './provider-event.service';
import { MOCK_ACCOUNT_KEY } from './providers/mock/mock-gateway.provider';
import { MockGatewayPurchaseEntity } from './providers/mock/mock-gateway-purchase.entity';
import {
  Harness,
  TEST_PURPOSE,
  createHarness,
  createUser,
  describeWithDatabase,
  handlerCalls,
} from './testing/payment.test-harness';

jest.setTimeout(60_000);

describeWithDatabase('payment core (PostgreSQL)', () => {
  let h: Harness;

  beforeAll(async () => {
    h = await createHarness({ refreshSchema: true });
  });
  afterAll(async () => {
    await h?.close();
  });
  beforeEach(() => {
    handlerCalls.length = 0;
  });

  const http = () => request(h.app.getHttpServer());
  const em = () => h.orm.em.fork();

  async function payable(
    payerId: number,
    overrides: { expiresAt?: Date; amountMinor?: number } = {},
  ) {
    const fork = em();
    return fork.transactional((tx) =>
      h.app.get(PayableService).createPayable(
        {
          purpose: TEST_PURPOSE,
          amountMinor: overrides.amountMinor ?? 2_450_000,
          currencyCode: 'IRT',
          payerUserId: payerId,
          returnPath: '/orders/1',
          description: 'Kish, 4 nights',
          expiresAt: overrides.expiresAt,
        },
        tx,
      ),
    );
  }

  function initiate(payablePublicId: string, userId: number, body: object) {
    return http()
      .post(`/payables/${payablePublicId}/payment-attempts`)
      .set('x-test-user', String(userId))
      .send(body);
  }

  /** Pay on the mock gateway's page, as the payer's browser would. */
  function payOnMock(attemptPublicId: string, outcome: string, timeouts = 0) {
    return http()
      .post(`/payments/mock-gateway/${attemptPublicId}`)
      .type('form')
      .send({ outcome, timeouts: String(timeouts) });
  }

  const count = (entity: never, where: object) => em().count(entity, where);

  async function startAttempt(userId: number, overrides = {}) {
    const p = await payable(userId, overrides);
    const res = await initiate(p.publicId, userId, {
      method: 'mock',
      idempotencyKey: randomUUID(),
    });
    expect(res.status).toBe(200);
    return { payable: p, attempt: res.body };
  }

  describe('initiation', () => {
    it('refuses a client-supplied amount, currency, purpose or payer', async () => {
      const user = await createUser(h.orm);
      const p = await payable(user.id);
      for (const extra of [
        { amount: 1 },
        { amountMinor: 1 },
        { currency: 'USD' },
        { currencyCode: 'USD' },
        { purpose: 'other' },
        { payer: 99 },
      ]) {
        const res = await initiate(p.publicId, user.id, {
          method: 'mock',
          idempotencyKey: randomUUID(),
          ...extra,
        });
        expect(res.status).toBe(400);
      }
      expect(
        await count(PaymentAttemptEntity as never, { payable: p.id }),
      ).toBe(0);
    });

    it('answers 403 to anyone but the payer', async () => {
      const payer = await createUser(h.orm);
      const stranger = await createUser(h.orm);
      const { payable: p, attempt } = await startAttempt(payer.id);

      const start = await initiate(p.publicId, stranger.id, {
        method: 'mock',
        idempotencyKey: randomUUID(),
      });
      expect(start.status).toBe(403);
      expect(start.body.code).toBe('payment.not_payer');

      const read = await http()
        .get(`/payment-attempts/${attempt.publicId}`)
        .set('x-test-user', String(stranger.id));
      expect(read.status).toBe(403);
    });

    it('returns one attempt for two identical requests, even concurrent ones', async () => {
      const user = await createUser(h.orm);
      const p = await payable(user.id);
      const body = { method: 'mock', idempotencyKey: randomUUID() };

      const [a, b] = await Promise.all([
        initiate(p.publicId, user.id, body),
        initiate(p.publicId, user.id, body),
      ]);
      const c = await initiate(p.publicId, user.id, body);
      expect([a.status, b.status, c.status]).toEqual([200, 200, 200]);
      expect(
        new Set([a.body.publicId, b.body.publicId, c.body.publicId]).size,
      ).toBe(1);
      expect(
        await count(PaymentAttemptEntity as never, { payable: p.id }),
      ).toBe(1);
      expect(
        await count(MockGatewayPurchaseEntity as never, {
          attemptPublicId: a.body.publicId,
        }),
      ).toBe(1);
      expect(a.body.status).toBe(PaymentAttemptStatus.REQUIRES_ACTION);
      expect(a.body.redirectUrl).toContain(
        `/payments/mock-gateway/${a.body.publicId}`,
      );
    });
  });

  describe('provider events and settlement', () => {
    it('turns duplicate events into one event row, one settlement and one effect', async () => {
      const user = await createUser(h.orm);
      const { payable: p, attempt } = await startAttempt(user.id);
      expect((await payOnMock(attempt.publicId, 'succeed')).status).toBe(303);

      const purchase = await em().findOneOrFail(MockGatewayPurchaseEntity, {
        attemptPublicId: attempt.publicId,
      });
      for (let i = 0; i < 3; i++) {
        const res = await http()
          .post('/payment-provider-events/mock')
          .send({ purchase: purchase.reference, event: 'succeeded' });
        expect(res.status).toBe(200);
      }
      const events = h.app.get(ProviderEventService);
      await events.processDue();
      await events.processDue();

      const attemptRow = await em().findOneOrFail(PaymentAttemptEntity, {
        publicId: attempt.publicId,
      });
      expect(
        await count(ProviderEventEntity as never, {
          providerPaymentReference: purchase.reference,
        }),
      ).toBe(1);
      expect(
        await count(PaymentSettlementEntity as never, { payable: p.id }),
      ).toBe(1);
      expect(await count(PaymentEffectEntity as never, { payable: p.id })).toBe(
        1,
      );
      expect(attemptRow.status).toBe(PaymentAttemptStatus.SUCCEEDED);
      expect(
        (await em().findOneOrFail(PayableEntity, { id: p.id })).status,
      ).toBe(PayableStatus.SETTLED);

      await h.app.get(PaymentEffectService).dispatchDue();
      await h.app.get(PaymentEffectService).dispatchDue();
      expect(
        handlerCalls.filter((c) => c.payablePublicId === p.publicId),
      ).toHaveLength(1);
    });

    it('never settles a verified amount or currency mismatch, and flags it', async () => {
      for (const [change, reason] of [
        [{ collectedAmountMinor: 1 }, PaymentReviewReason.AMOUNT_MISMATCH],
        [{ currencyCode: 'USD' }, PaymentReviewReason.CURRENCY_MISMATCH],
      ] as const) {
        const user = await createUser(h.orm);
        const { payable: p, attempt } = await startAttempt(user.id);
        await em().nativeUpdate(
          MockGatewayPurchaseEntity,
          { attemptPublicId: attempt.publicId },
          change,
        );
        await payOnMock(attempt.publicId, 'succeed');
        await h.app.get(ProviderEventService).processDue();

        const row = await em().findOneOrFail(PaymentAttemptEntity, {
          publicId: attempt.publicId,
        });
        expect(row.reviewReason).toBe(reason);
        expect(row.status).toBe(PaymentAttemptStatus.PENDING_CONFIRMATION);
        expect(
          await count(PaymentSettlementEntity as never, { payable: p.id }),
        ).toBe(0);
        expect(
          (await em().findOneOrFail(PayableEntity, { id: p.id })).status,
        ).toBe(PayableStatus.OPEN);
      }
    });

    it('never settles a verified reference or merchant account mismatch', async () => {
      const user = await createUser(h.orm);
      const { attempt } = await startAttempt(user.id);
      const row = await em().findOneOrFail(PaymentAttemptEntity, {
        publicId: attempt.publicId,
      });
      const settle = h.app.get(PaymentSettlementService);
      const base = {
        outcome: 'succeeded' as const,
        amountMinor: row.amountMinor,
        currencyCode: row.currencyCode,
        providerPaymentReference: row.providerPaymentReference!,
        providerAccountKey: MOCK_ACCOUNT_KEY,
        occurredAt: new Date(),
      };
      expect(
        await settle.settle(
          row.id,
          { ...base, providerPaymentReference: 'mock_someone-else' },
          SettlementVerificationSource.PROVIDER_API,
        ),
      ).toBe('mismatch');
      expect(
        (await em().findOneOrFail(PaymentAttemptEntity, { id: row.id }))
          .reviewReason,
      ).toBe(PaymentReviewReason.REFERENCE_MISMATCH);

      const { attempt: second } = await startAttempt(user.id);
      const secondRow = await em().findOneOrFail(PaymentAttemptEntity, {
        publicId: second.publicId,
      });
      expect(
        await settle.settle(
          secondRow.id,
          {
            ...base,
            providerPaymentReference: secondRow.providerPaymentReference!,
            providerAccountKey: 'another-merchant',
          },
          SettlementVerificationSource.PROVIDER_API,
        ),
      ).toBe('mismatch');
      expect(
        await count(PaymentSettlementEntity as never, {
          paymentAttempt: { $in: [row.id, secondRow.id] },
        }),
      ).toBe(0);
    });

    it('settles once when two success paths race on one attempt', async () => {
      const user = await createUser(h.orm);
      const { payable: p, attempt } = await startAttempt(user.id);
      await em().nativeUpdate(
        MockGatewayPurchaseEntity,
        { attemptPublicId: attempt.publicId },
        { status: 'succeeded' as never },
      );
      const row = await em().findOneOrFail(PaymentAttemptEntity, {
        publicId: attempt.publicId,
      });
      // The event worker and the reconciler both reach "succeeded" at once.
      await em().nativeUpdate(
        PaymentAttemptEntity,
        { id: row.id },
        { reconcileAfter: new Date(0) },
      );
      await em().insert(ProviderEventEntity, {
        provider: 'mock',
        providerAccountKey: MOCK_ACCOUNT_KEY,
        providerEventKey: `${row.providerPaymentReference}:succeeded`,
        paymentAttempt: row.id,
        receivedAt: new Date(),
        status: 'received' as never,
        attemptCount: 0,
        nextAttemptAt: new Date(0),
        created_at: new Date(),
        updated_at: new Date(),
      });
      await Promise.all([
        h.app.get(ProviderEventService).processDue(),
        h.app.get(PaymentReconcilerService).reconcileDue(),
      ]);
      expect(
        await count(PaymentSettlementEntity as never, { payable: p.id }),
      ).toBe(1);
      expect(await count(PaymentEffectEntity as never, { payable: p.id })).toBe(
        1,
      );
    });

    it('settles a payable once when two of its attempts succeed concurrently', async () => {
      const user = await createUser(h.orm);
      const p = await payable(user.id);
      const attempts = [];
      for (let i = 0; i < 2; i++) {
        const res = await initiate(p.publicId, user.id, {
          method: 'mock',
          idempotencyKey: randomUUID(),
        });
        attempts.push(
          await em().findOneOrFail(PaymentAttemptEntity, {
            publicId: res.body.publicId,
          }),
        );
      }
      const settle = h.app.get(PaymentSettlementService);
      const results = await Promise.all(
        attempts.map((a) =>
          settle.settle(
            a.id,
            {
              outcome: 'succeeded',
              amountMinor: a.amountMinor,
              currencyCode: a.currencyCode,
              providerPaymentReference: a.providerPaymentReference!,
              providerAccountKey: MOCK_ACCOUNT_KEY,
              occurredAt: new Date(),
            },
            SettlementVerificationSource.PROVIDER_API,
          ),
        ),
      );
      expect(results.sort()).toEqual(['recorded_for_review', 'settled']);
      const settlements = await em().find(PaymentSettlementEntity, {
        payable: p.id,
      });
      expect(settlements).toHaveLength(2);
      expect(settlements.filter((s) => s.reviewReason)).toEqual([
        expect.objectContaining({
          reviewReason: PaymentReviewReason.PAYABLE_ALREADY_SETTLED,
        }),
      ]);
      expect(await count(PaymentEffectEntity as never, { payable: p.id })).toBe(
        1,
      );
    });

    it('keeps a timed-out verification pending until the reconciler resolves it', async () => {
      const user = await createUser(h.orm);
      const { payable: p, attempt } = await startAttempt(user.id);
      await payOnMock(attempt.publicId, 'succeed', 1);
      await h.app.get(ProviderEventService).processDue();

      const pending = await em().findOneOrFail(PaymentAttemptEntity, {
        publicId: attempt.publicId,
      });
      expect(pending.status).toBe(PaymentAttemptStatus.PENDING_CONFIRMATION);
      expect(pending.reviewReason).toBeNull();
      expect(
        await count(PaymentSettlementEntity as never, { payable: p.id }),
      ).toBe(0);

      const later = new Date(Date.now() + RECONCILE_AFTER_MS + 1000);
      await h.app.get(PaymentReconcilerService).reconcileDue(later);
      const resolved = await em().findOneOrFail(PaymentAttemptEntity, {
        id: pending.id,
      });
      expect(resolved.status).toBe(PaymentAttemptStatus.SUCCEEDED);
      expect(
        await count(PaymentSettlementEntity as never, { payable: p.id }),
      ).toBe(1);
    });

    it('fails an abandoned purchase through the reconciler, never settling it', async () => {
      const user = await createUser(h.orm);
      const { payable: p, attempt } = await startAttempt(user.id);
      await payOnMock(attempt.publicId, 'abandon');
      await h.app
        .get(PaymentReconcilerService)
        .reconcileDue(new Date(Date.now() + RECONCILE_AFTER_MS + 1000));
      const row = await em().findOneOrFail(PaymentAttemptEntity, {
        publicId: attempt.publicId,
      });
      expect(row.status).toBe(PaymentAttemptStatus.FAILED);
      expect(row.failureCode).toBe('abandoned');
      expect(
        (await em().findOneOrFail(PayableEntity, { id: p.id })).status,
      ).toBe(PayableStatus.OPEN);
    });

    it('records a settlement on an expired payable, flags it, and calls no handler', async () => {
      const user = await createUser(h.orm);
      const { payable: p, attempt } = await startAttempt(user.id);
      await em().nativeUpdate(
        PayableEntity,
        { id: p.id },
        { expiresAt: new Date(Date.now() - 1000) },
      );
      expect(
        await h.app.get(PayableService).expireDue(),
      ).toBeGreaterThanOrEqual(1);

      await payOnMock(attempt.publicId, 'succeed');
      await h.app.get(ProviderEventService).processDue();
      await h.app.get(PaymentEffectService).dispatchDue();

      const [settlement] = await em().find(PaymentSettlementEntity, {
        payable: p.id,
      });
      expect(settlement.reviewReason).toBe(PaymentReviewReason.PAYABLE_EXPIRED);
      expect(await count(PaymentEffectEntity as never, { payable: p.id })).toBe(
        0,
      );
      expect(
        (await em().findOneOrFail(PayableEntity, { id: p.id })).status,
      ).toBe(PayableStatus.EXPIRED);
      expect(
        handlerCalls.filter((c) => c.payablePublicId === p.publicId),
      ).toHaveLength(0);

      const review = await em().findOneOrFail(PaymentAttemptEntity, {
        publicId: attempt.publicId,
      });
      expect(review.status).toBe(PaymentAttemptStatus.SUCCEEDED);
    });
  });

  describe('durable effect delivery', () => {
    it('applies an effect left pending by a crash exactly once after a restart', async () => {
      const user = await createUser(h.orm);
      const { payable: p, attempt } = await startAttempt(user.id);
      await payOnMock(attempt.publicId, 'succeed');
      // The worker settles, then the process dies before dispatching.
      await h.app.get(ProviderEventService).processDue();
      const effect = await em().findOneOrFail(PaymentEffectEntity, {
        payable: p.id,
      });
      expect(effect.status).toBe(PaymentEffectStatus.PENDING);
      await h.close();

      h = await createHarness();
      const effects = h.app.get(PaymentEffectService);
      expect(await effects.dispatchDue()).toBe(1);
      expect(await effects.dispatchDue()).toBe(0);

      const calls = handlerCalls.filter(
        (c) => c.payablePublicId === p.publicId,
      );
      expect(calls).toHaveLength(1);
      const settlement = await em().findOneOrFail(PaymentSettlementEntity, {
        payable: p.id,
      });
      expect(calls[0]).toMatchObject({
        settlementId: settlement.publicId,
        amountMinor: 2_450_000,
        currencyCode: 'IRT',
      });
      expect(
        (await em().findOneOrFail(PaymentEffectEntity, { id: effect.id }))
          .status,
      ).toBe(PaymentEffectStatus.APPLIED);
    });

    it('retries a failing handler with backoff instead of losing the effect', async () => {
      const user = await createUser(h.orm);
      const { payable: p, attempt } = await startAttempt(user.id);
      await payOnMock(attempt.publicId, 'succeed');
      await h.app.get(ProviderEventService).processDue();

      const payables = h.app.get(PayableService);
      const original = payables.handlerFor(TEST_PURPOSE)!;
      const handlers = (
        payables as unknown as { handlers: Map<string, unknown> }
      ).handlers;
      handlers.set(TEST_PURPOSE, async () => {
        throw new Error('domain unavailable');
      });
      await h.app.get(PaymentEffectService).dispatchDue();
      let effect = await em().findOneOrFail(PaymentEffectEntity, {
        payable: p.id,
      });
      expect(effect.status).toBe(PaymentEffectStatus.PENDING);
      expect(effect.attemptCount).toBe(1);
      expect(effect.nextAttemptAt.getTime()).toBeGreaterThan(Date.now());

      handlers.set(TEST_PURPOSE, original);
      await h.app
        .get(PaymentEffectService)
        .dispatchDue(new Date(Date.now() + 60_000));
      effect = await em().findOneOrFail(PaymentEffectEntity, { payable: p.id });
      expect(effect.status).toBe(PaymentEffectStatus.APPLIED);
      expect(
        handlerCalls.filter((c) => c.payablePublicId === p.publicId),
      ).toHaveLength(1);
    });
  });

  describe('browser routes', () => {
    it('sends the browser return to the attempt page by public id only', async () => {
      const id = randomUUID();
      const res = await http().get(
        `/payments/return/${id}?status=paid&success=1`,
      );
      expect(res.status).toBe(302);
      expect(res.headers.location).toBe(
        `http://app.test/payments/attempts/${id}`,
      );
    });

    it('serves the mock gateway page outside production', async () => {
      const user = await createUser(h.orm);
      const { attempt } = await startAttempt(user.id);
      const res = await http().get(
        `/payments/mock-gateway/${attempt.publicId}`,
      );
      expect(res.status).toBe(200);
      expect(res.text).toContain('Succeed');
    });
  });
});
