import { ConditionalModule } from '@nestjs/config';
import { PaymentModule } from './payment.module';
import { MockGatewayModule } from './providers/mock/mock-gateway.module';

/** The mock gateway is loaded only when this holds. */
export const isMockGatewayEnabled = (env: NodeJS.ProcessEnv) =>
  env.NODE_ENV !== 'production';

/**
 * Import these in `AppModule`. The mock gateway's module — its provider,
 * table and routes — is decided after the environment is loaded, so a
 * production deployment has no mock routes at all.
 */
export const paymentModules = [
  PaymentModule,
  ConditionalModule.registerWhen(MockGatewayModule, isMockGatewayEnabled),
];
