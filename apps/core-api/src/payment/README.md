# Payment core

The `main-billing` module: a payment core a project can trust with real money. It
replaces the earlier prototype (orders with client-supplied amounts, a generic
transaction table, provider callbacks handled inline). That prototype, including its
Jibit, Zibal, card-to-card and bank-deposit providers, stays in Git history for the
adapters that follow.

## What a domain does

A domain record (a subscription invoice, a tour order) owns one `Payable` through its
own foreign key. The core never points back at the domain and stores no product type,
product id or free-form metadata — only a registered `purpose` key.

```ts
@Module({ imports: [PaymentModule] })
export class OrdersModule implements OnModuleInit {
  constructor(private readonly payables: PayableService) {}

  onModuleInit() {
    // Runs inside the transaction that marks the effect applied: write the
    // domain change through `em` and it commits exactly once. Idempotent on
    // `settlementId`, and no external calls in here.
    this.payables.registerPayableHandler('orders.order', async (event, em) => {
      const order = await em.findOneOrFail(OrderEntity, { payable: { publicId: event.payablePublicId } });
      if (order.settlementId === event.settlementId) return;
      order.markPaid(event.settlementId, event.settledAt);
    });
  }
}

// Inside the domain's own transaction, with a server-derived amount:
const payable = await this.payables.createPayable(
  { purpose: 'orders.order', amountMinor, currencyCode: 'IRT', payerUserId,
    returnPath: `/orders/${order.id}`, description: 'Kish, 4 nights', expiresAt },
  em,
);
order.payable = payable;
```

`cancelPayable(publicId)` cancels an open payable and refuses a settled one.

## Records

| Record | Meaning |
|---|---|
| `PayableEntity` | What a user owes: `amountMinor` + `currencyCode`, `payer`, `status` (`open`, `settled`, `canceled`, `expired`), `returnPath`, `description` |
| `PaymentAttemptEntity` | One try through one method/provider. Unique `(payable, idempotencyKey)` and `(provider, providerAccountKey, providerPaymentReference)`. Its `publicId` is the client reference sent to the provider |
| `ProviderEventEntity` | Durable callback/webhook inbox, unique `(provider, providerAccountKey, providerEventKey)` |
| `PaymentSettlementEntity` | Immutable evidence money arrived. Unique per attempt and per `settlementKey`. A settlement that cannot be applied is still recorded, with a `reviewReason` |
| `PaymentEffectEntity` | The durable "tell the domain" step, unique per settlement, delivered until applied |

Money is a safe integer `amountMinor` plus an explicit `currencyCode`
(`CURRENCY_EXPONENTS`). `IRT` (toman) has exponent 0; a rial-only gateway converts
inside its adapter.

## HTTP

| Route | Who | What |
|---|---|---|
| `POST /payables/:publicId/payment-attempts` `{method, idempotencyKey}` | the payer | Starts or returns the attempt. Any other body field — amount, currency, payer, purpose — is a 400 |
| `GET /payment-attempts/:publicId` | the payer | Canonical status, payable summary, `redirectUrl` while action is required |
| `POST /payment-provider-events/:provider` | public | Parses (and signature-checks) the event, stores it idempotently, acknowledges |
| `GET /payments/return/:attemptPublicId` | public | Browser return; 302 to the PWA `/payments/attempts/:publicId`. Presentation only |
| `GET /admin/payments/needs-review` | admin | Read-only queue of flagged attempts, settlements, events and effects |

Anyone but the payer gets 403. The PWA page `/[locale]/payments/attempts/[publicId]`
polls the attempt and links to `returnPath`; it never reads its query string.

## Flow and workers

1. Initiation: a short transaction locks the payable and creates the attempt (amount and
   currency copied from the payable). The provider is called **after** commit. A
   definitive refusal fails the attempt; a timeout leaves it `created` for the reconciler.
2. The provider's event is stored by the public endpoint. The **event worker** verifies
   it with the provider. Success → settlement; failure → `failed`; unknown →
   `pending_confirmation`.
3. The **settlement transaction** locks the attempt and then the payable. It checks the
   verified amount, currency, reference and merchant account, then inserts the
   settlement, marks the attempt and payable, and writes the `PaymentEffect`. A
   mismatch never settles; the attempt is flagged. Money for an expired, canceled or
   already settled payable is recorded and flagged, with no effect.
4. The **effect worker** runs the purpose's handler and marks the effect applied in one
   transaction. Failures retry with backoff; exhausted ones become `needs_review`.
5. The **reconciler** inquires about open attempts past `reconcileAfter`. It never
   re-initiates, and flags `unresolved` after `MAX_RECONCILE_CHECKS`.
6. The **expiry worker** expires open payables past `expiresAt`.

Every worker is a sweep over due rows (`FOR UPDATE SKIP LOCKED`, `attemptCount`,
`nextAttemptAt`) on the Bull queue `payments`. `PaymentJobs.kick` runs a sweep right
after a commit; a repeatable sweep every 30 s covers crashes and restarts. EventEmitter
is not used for delivery.

## Providers

Implement `PaymentProvider` (`providers/payment-provider.port.ts`) in its own module and
call `PaymentProviderRegistry.register(this)` from `onModuleInit`. The adapter owns
authentication, signing, exact units, timeouts and redaction. It throws
`ProviderRejectedError` only for a definitive refusal; anything else is unknown.

The **mock gateway** (`providers/mock/`) is for development and tests only:

- Its state lives in `mock_gateway_purchase`.
- Its page `GET /payments/mock-gateway/:attemptPublicId` has Succeed, Fail and Abandon
  buttons, plus a "verification timeouts" choice. Succeed and Fail post a provider event.
- It supports `inquire`. `MOCK_GATEWAY_DELAY_MS` slows every call.

`paymentModules` loads the mock gateway through `ConditionalModule` only when
`NODE_ENV !== 'production'`. In production its provider and routes do not exist.

## Configuration

`PAYMENT_PUBLIC_API_URL` (absolute API base for provider callbacks and returns),
`APP_PUBLIC_URL` (PWA origin for the browser return; empty keeps it relative),
`MOCK_GATEWAY_DELAY_MS`.

## Tests

`payment.integration.spec.ts` and `payment.production.integration.spec.ts` run against
a real PostgreSQL database that they wipe. Set `PAYMENT_TEST_DATABASE_URL` to one,
otherwise they are skipped:

```bash
PAYMENT_TEST_DATABASE_URL=postgresql://postgres:<password>@localhost:5432/payment_core_test \
  pnpm --filter core-api test -- src/payment
```

## Not built yet

- Real gateway adapters, manual payment evidence, refunds, wallet and settlement
  reports.
- Operator actions on the review queue.
- `main-subscription` and `main-wallet` still import the removed `OrderEntity` and
  `TransactionEntity`. They need a follow-up rework onto `Payable` before they can merge
  with this branch.
