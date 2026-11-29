import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';
import { PaymentModule } from '../../payment.module';
import { MockGatewayController } from './mock-gateway.controller';
import { MockGatewayPurchaseEntity } from './mock-gateway-purchase.entity';
import { MockGatewayProvider } from './mock-gateway.provider';

/**
 * The development payment gateway. Imported only through `paymentModules`,
 * which leaves it out entirely when `NODE_ENV=production`.
 */
@Module({
  imports: [
    MikroOrmModule.forFeature([MockGatewayPurchaseEntity]),
    PaymentModule,
  ],
  controllers: [MockGatewayController],
  providers: [MockGatewayProvider],
})
export class MockGatewayModule {}
