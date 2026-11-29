import { MikroOrmModule } from '@mikro-orm/nestjs';
import { BullModule } from '@nestjs/bull';
import { Module } from '@nestjs/common';
import { PayableEntity } from './entities/payable.entity';
import { PaymentAttemptEntity } from './entities/payment-attempt.entity';
import { PaymentEffectEntity } from './entities/payment-effect.entity';
import { PaymentSettlementEntity } from './entities/payment-settlement.entity';
import { ProviderEventEntity } from './entities/provider-event.entity';
import { PayableService } from './payable.service';
import { PaymentAttemptService } from './payment-attempt.service';
import { PaymentEffectService } from './payment-effect.service';
import { PaymentReconcilerService } from './payment-reconciler.service';
import { PaymentReviewService } from './payment-review.service';
import { PaymentSettlementService } from './payment-settlement.service';
import { PaymentConfig } from './payment.config';
import { PAYMENT_QUEUE } from './payment.constants';
import {
  PaymentAdminController,
  PaymentAttemptController,
  PaymentPublicController,
} from './payment.controller';
import { PaymentJobs } from './payment.jobs';
import { PaymentProcessor } from './payment.processor';
import { ProviderEventService } from './provider-event.service';
import { PaymentProviderRegistry } from './providers/payment-provider.registry';

/**
 * The payment core: payables, attempts, the provider event inbox,
 * settlements and durable effects. Domains use `PayableService`; providers
 * register with `PaymentProviderRegistry`. See `README.md`.
 */
@Module({
  imports: [
    MikroOrmModule.forFeature([
      PayableEntity,
      PaymentAttemptEntity,
      PaymentSettlementEntity,
      ProviderEventEntity,
      PaymentEffectEntity,
    ]),
    BullModule.registerQueue({ name: PAYMENT_QUEUE }),
  ],
  controllers: [
    PaymentAttemptController,
    PaymentPublicController,
    PaymentAdminController,
  ],
  providers: [
    PaymentConfig,
    PaymentProviderRegistry,
    PaymentJobs,
    PayableService,
    PaymentAttemptService,
    PaymentSettlementService,
    ProviderEventService,
    PaymentEffectService,
    PaymentReconcilerService,
    PaymentReviewService,
    PaymentProcessor,
  ],
  exports: [
    PayableService,
    PaymentProviderRegistry,
    PaymentConfig,
    ProviderEventService,
  ],
})
export class PaymentModule {}
