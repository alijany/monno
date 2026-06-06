import { Module, forwardRef } from '@nestjs/common';
import { MikroOrmModule } from '@mikro-orm/nestjs';
import { ConfigModule } from '@nestjs/config';
import { HttpModule } from '@nestjs/axios';

// Entities
import { OrderEntity } from './order/order.entity';
import { TransactionEntity } from './transaction/transaction.entity';
import { PaymentReceipt } from './payment/entities/payment-receipt.entity';

// Controllers
import { OrderController } from './order/order.controller';
import { TransactionController } from './transaction/transaction.controller';
import { PaymentController } from './payment/controllers/payment.controller';

// Services
import { OrderService } from './order/order.service';
import { TransactionService } from './transaction/transaction.service';
import { PaymentService } from './payment/services/payment.service';
import { PaymentReceiptService } from './payment/services/payment.service.receipt';
import { OrderReceiptService } from './order/order.service.receipt';

// Payment Providers
import { JibitGatewayService } from './payment/providers/jibit-gateway.service';
import { ZibalGatewayService } from './payment/providers/zibal-gateway.service';
import { MockGatewayService } from './payment/providers/mock-gateway.service';
// import { CardToCardService } from './payment/providers/card-to-card.service';
// import { BankDepositService } from './payment/providers/bank-deposit.service';

// Configs
import jibitConfig from './payment/jibit.config';
import zibalConfig from './payment/zibal.config';

// Other Modules
import { UserModule } from '../user/user.module';
import { S3StorageModule } from '../storage/s3-storage.module';
import { NotificationModule } from '../notification/notification.module';
import { WalletModule } from '../wallet/wallet.module';
import { SubscriptionModule } from '../subscription/subscription.module';

@Module({
  imports: [
    MikroOrmModule.forFeature([OrderEntity, TransactionEntity, PaymentReceipt]),
    ConfigModule.forFeature(jibitConfig),
    ConfigModule.forFeature(zibalConfig),
    HttpModule,
    UserModule,
    S3StorageModule,
    NotificationModule,
    forwardRef(() => WalletModule),
    forwardRef(() => SubscriptionModule),
  ],
  controllers: [OrderController, TransactionController, PaymentController],
  providers: [
    OrderService,
    TransactionService,
    PaymentService,
    PaymentReceiptService,
    OrderReceiptService,
    JibitGatewayService,
    ZibalGatewayService,
    MockGatewayService,
  ],
  exports: [
    OrderService,
    TransactionService,
    PaymentService,
    PaymentReceiptService,
  ],
})
export class BillingModule {}
