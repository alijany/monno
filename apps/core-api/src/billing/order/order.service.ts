import {
  EntityRepository,
  FilterQuery,
  QueryOrder,
  Transactional,
} from '@mikro-orm/core';
import { InjectRepository } from '@mikro-orm/nestjs/mikro-orm.common';
import {
  ForbiddenException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { BaseRepositoryService } from 'src/libs/orm/orm.repository.service.base';
import {
  PaymentMethod,
  PaymentType,
} from '../payment/enums/payment-method.enum';
import { PaymentService } from '../payment/services/payment.service';
import { TransactionStatus } from '../transaction/transaction.constants';
import { TransactionService } from '../transaction/transaction.service';
import { UserEntity } from 'src/user/user.entity';
import { CreateOrderData } from './dtos/order.create.dto';
import { GetOrdersQueryDto, OrdersResponseDto } from './dtos/order.dto';
import { OrderStatus } from './order.constants';
import { OrderEntity } from './order.entity';

@Injectable()
export class OrderService extends BaseRepositoryService<OrderEntity> {
  private readonly logger = new Logger(OrderService.name);

  constructor(
    @InjectRepository(OrderEntity)
    repository: EntityRepository<OrderEntity>,
    protected eventEmitter: EventEmitter2,
    private readonly paymentService: PaymentService,
    private readonly transactionService: TransactionService,
  ) {
    super(repository);
  }

  async findPaginated(
    query: GetOrdersQueryDto,
    userId: number,
  ): Promise<OrdersResponseDto> {
    const { page = 0, limit = 10, status } = query;
    // build filter object
    const where: FilterQuery<OrderEntity> = {
      customer: userId,
    };

    if (status) where.status = status;

    // fetch paginated data
    const [orders, total] = await this.findAll(where, {
      limit,
      offset: page * limit,
      orderBy: { created_at: QueryOrder.DESC },
    });

    // map to DTO
    const data = orders.map((order) => ({
      id: order.id,
      amount: order.amount,
      status: order.status,
      created_at: order.created_at,
    }));

    return {
      data,
      meta: {
        page,
        limit,
        total,
        pageCount: Math.ceil(total / limit),
      },
    };
  }

  mapOrderDetail(order: OrderEntity) {
    return {
      id: order.id,
      amount: order.amount,
      status: order.status,
      created_at: order.created_at,
    };
  }

  async getOrderStatus(id: number, userId: number) {
    const order = await this.findOne({ id, customer: userId });
    return {
      status: order.status,
    };
  }

  @Transactional()
  async retryFailedOrder(
    orderId: number,
    paymentMethod: PaymentMethod,
    user: UserEntity,
  ): Promise<{
    order: OrderEntity;
    redirectUrl?: string;
    clientReferenceNumber?: number;
  }> {
    const order = await this.findOne({ id: orderId, customer: user });

    if (!order) {
      throw new NotFoundException('سفارش مورد نظر یافت نشد.');
    }

    if (order.status === OrderStatus.SUCCESSFUL) {
      throw new ForbiddenException('این سفارش قبلا با موفقیت ثبت شده است.');
    }

    // Reset order status to PENDING
    order.status = OrderStatus.PENDING;

    return this._initiatePayment(order, paymentMethod);
  }

  @Transactional()
  async createOrder(
    data: CreateOrderData,
    user: UserEntity | number,
  ): Promise<{
    order: OrderEntity;
    redirectUrl?: string;
    clientReferenceNumber?: number;
  }> {
    const order = await this.create({
      amount: data.amount,
      status: OrderStatus.PENDING,
      customer: user,
      productType: data.productType,
      productId: data.productId,
      productMetadata: data.productMetadata,
      discountCodeId: data.discountCodeId,
      originalAmount: data.originalAmount,
      discountAmount: data.discountAmount,
    });

    return this._initiatePayment(order, data.paymentMethod);
  }

  private async _initiatePayment(
    order: OrderEntity,
    paymentMethod: PaymentMethod,
  ) {
    // Create a transaction record
    const transaction = await this.transactionService.createPaymentTransaction(
      order,
      order.amount,
      { gatewayName: paymentMethod },
    );

    // Get the payment provider to determine the payment type
    const provider = this.paymentService.getProvider(paymentMethod);
    if (!provider) {
      this.logger.error(`Unsupported payment method: ${paymentMethod}`);
      await this.transactionService.updateTransactionStatus(
        transaction.id,
        TransactionStatus.FAILED,
        {
          responseMessage: 'روش پرداخت پشتیبانی نمی‌شود',
        },
      );
      return { order };
    }

    const paymentType = provider.getType();

    try {
      if (paymentType === PaymentType.GATEWAY) {
        // Gateway payment - initiate payment and get redirect URL
        const gatewayPayment = await this.paymentService.initiateGatewayPayment(
          paymentMethod,
          order.amount,
          transaction.id.toString(),
          `Payment for order ${order.id}`,
        );

        // Update transaction with gateway's purchase ID
        transaction.gatewayTransactionId = gatewayPayment.purchaseId;
        await this.transactionService.persistAndFlush(transaction);

        return {
          order: order,
          redirectUrl: gatewayPayment.pspSwitchingUrl,
        };
      } else {
        // Manual payment - just return the order without redirect URL
        // The frontend will handle showing the manual payment instructions
        this.logger.log(
          `Manual payment method ${paymentMethod} selected for order ${order.id}`,
        );
        return {
          order: order,
          clientReferenceNumber: transaction.id,
        };
      }
    } catch (error) {
      this.logger.error(
        `خطا در ایجاد پرداخت برای سفارش ${order.id}, تراکنش ${transaction.id}:`,
        error,
      );

      await this.transactionService.updateTransactionStatus(
        transaction.id,
        TransactionStatus.FAILED,
        {
          responseMessage: 'خطا در ایجاد پرداخت',
        },
      );
      // return { order: order };

      throw new HttpException(
        'خطا در ایجاد پرداخت. لطفا مجددا تلاش کنید.',
        500,
      );
    }
  }
}
