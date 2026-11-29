import { Process, Processor } from '@nestjs/bull';
import { PayableService } from './payable.service';
import { PaymentEffectService } from './payment-effect.service';
import { PaymentReconcilerService } from './payment-reconciler.service';
import { PAYMENT_QUEUE, PaymentJob } from './payment.constants';
import { ProviderEventService } from './provider-event.service';

/**
 * The payment workers. Each job is a sweep over due PostgreSQL rows, with
 * bounded retries and `nextAttemptAt` kept on the rows themselves; Bull only
 * decides when a sweep runs. Concurrency 1 per job keeps sweeps from
 * overlapping in one process; `SKIP LOCKED` keeps several processes apart.
 */
@Processor(PAYMENT_QUEUE)
export class PaymentProcessor {
  constructor(
    private readonly events: ProviderEventService,
    private readonly effects: PaymentEffectService,
    private readonly reconciler: PaymentReconcilerService,
    private readonly payables: PayableService,
  ) {}

  @Process({ name: PaymentJob.PROCESS_EVENTS, concurrency: 1 })
  processEvents() {
    return this.events.processDue();
  }

  @Process({ name: PaymentJob.DISPATCH_EFFECTS, concurrency: 1 })
  dispatchEffects() {
    return this.effects.dispatchDue();
  }

  @Process({ name: PaymentJob.RECONCILE_ATTEMPTS, concurrency: 1 })
  reconcileAttempts() {
    return this.reconciler.reconcileDue();
  }

  @Process({ name: PaymentJob.EXPIRE_PAYABLES, concurrency: 1 })
  expirePayables() {
    return this.payables.expireDue();
  }
}
