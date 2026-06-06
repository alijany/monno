import { FilterQuery, ObjectQuery } from '@mikro-orm/core';
import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { RolesGuard } from 'src/auth/guards/roles.guard';
import { OrderEntity, ProductType } from 'src/billing/order/order.entity';
import { Role } from 'src/roles/roles.constants';
import { UserEntity } from 'src/user/user.entity';
import { CreateTransactionRequestDto } from './dtos/create-transaction-request.dto';
import { TransactionFilterDto } from './dtos/transaction-filter.dto';
import { TransactionResponseDto } from './dtos/transaction-response.dto';
import { UpdateTransactionStatusDto } from './dtos/update-transaction-status.dto';
import { TransactionStatus } from './transaction.constants';
import { TransactionEntity } from './transaction.entity';
import { TransactionService } from './transaction.service';

@Controller('transactions')
@UseGuards(JwtAuthGuard, RolesGuard)
export class TransactionController {
  constructor(private readonly transactionService: TransactionService) {}

  @Post()
  @Roles(Role.ADMIN)
  async createTransaction(
    @Body() createTransactionDto: CreateTransactionRequestDto,
  ): Promise<TransactionResponseDto> {
    const transaction = await this.transactionService.create({
      order: createTransactionDto.orderId,
      amount: createTransactionDto.amount,
      type: createTransactionDto.type,
      status: TransactionStatus.PENDING,
      description: createTransactionDto.description,
      cardNumber: createTransactionDto.cardNumber,
      cardHolderName: createTransactionDto.cardHolderName,
      gatewayName: createTransactionDto.gatewayData?.gatewayName,
      gatewayTransactionId:
        createTransactionDto.gatewayData?.gatewayTransactionId,
      gatewayRefId: createTransactionDto.gatewayData?.gatewayRefId,
      metaData: createTransactionDto.gatewayData?.metaData,
    });

    return this.mapTransactionToDto(transaction);
  }

  @Get()
  async findAll(
    @Query() filterDto: TransactionFilterDto,
    @CurrentUser() user: UserEntity,
  ) {
    const filter: FilterQuery<TransactionEntity> = {
      order: { customer: user.id },
    };

    if (filterDto.orderId) {
      filter.order = filterDto.orderId;
    }

    if (filterDto.type) {
      filter.type = filterDto.type;
    }

    if (filterDto.status) {
      filter.status = filterDto.status;
    }

    if (filterDto.gatewayName) {
      filter.gatewayName = filterDto.gatewayName;
    }

    if (filterDto.gatewayTransactionId) {
      filter.gatewayTransactionId = filterDto.gatewayTransactionId;
    }

    if (filterDto.gatewayRefId) {
      filter.gatewayRefId = filterDto.gatewayRefId;
    }

    if (filterDto.fromDate || filterDto.toDate) {
      filter.created_at = {};
      if (filterDto.fromDate) {
        filter.created_at.$gte = filterDto.fromDate;
      }
      if (filterDto.toDate) {
        filter.created_at.$lte = filterDto.toDate;
      }
    }

    if (filterDto.search) {
      filter.$or = [
        { description: { $like: `%${filterDto.search}%` } },
        { gatewayTransactionId: { $like: `%${filterDto.search}%` } },
        { cardHolderName: { $like: `%${filterDto.search}%` } },
        { gatewayRefId: { $like: `%${filterDto.search}%` } },
      ];
    }

    const sortBy = filterDto.sortBy ?? 'created_at';
    const sortOrder = filterDto.sortOrder ?? 'DESC';

    const [transactions, total] = await this.transactionService.findAll(
      filter,
      {
        limit: filterDto.limit ?? 10,
        offset: (filterDto.page ?? 0) * (filterDto.limit ?? 10),
        orderBy: { [sortBy]: sortOrder },
        populate: ['order'] as never,
      },
    );

    return {
      items: transactions.map((transaction) =>
        this.mapTransactionToDto(transaction),
      ),
      meta: {
        total,
        page: filterDto.page ?? 0,
        limit: filterDto.limit ?? 10,
        pageCount: Math.ceil(total / (filterDto.limit ?? 10)),
      },
    };
  }

  @Get(':id')
  @Roles(Role.ADMIN)
  async findOne(@Param('id') id: string): Promise<TransactionResponseDto> {
    const transaction = await this.transactionService.findOne({ id: +id });
    return this.mapTransactionToDto(transaction);
  }

  @Get('user/:userId')
  @Roles(Role.ADMIN)
  async findByUser(
    @Param('userId') userId: string,
  ): Promise<TransactionResponseDto[]> {
    const transactions = await this.transactionService.findUserTransactions(
      +userId,
    );
    return transactions.map((transaction) =>
      this.mapTransactionToDto(transaction),
    );
  }

  @Get('orders/:orderId')
  async findByOrder(@Param('orderId') orderId: string) {
    const orderFilter: ObjectQuery<OrderEntity> = {
      id: +orderId,
    };

    const [transactions, total] =
      await this.transactionService.findOrderTransactions({
        order: orderFilter,
      });

    return {
      items: transactions.map((transaction) =>
        this.mapTransactionToDto(transaction),
      ),
      meta: {
        total,
      },
    };
  }

  @Patch(':id/status')
  @Roles(Role.ADMIN)
  async updateStatus(
    @Param('id') id: string,
    @Body() updateStatusDto: UpdateTransactionStatusDto,
  ): Promise<TransactionResponseDto> {
    const transaction = await this.transactionService.updateTransactionStatus(
      +id,
      updateStatusDto.status,
      {
        gatewayTransactionId: updateStatusDto.gatewayTransactionId,
        gatewayRefId: updateStatusDto.gatewayRefId,
        responseCode: updateStatusDto.responseCode,
        responseMessage: updateStatusDto.responseMessage,
        metaData: updateStatusDto.metaData,
      },
    );

    return this.mapTransactionToDto(transaction);
  }

  private mapTransactionToDto(
    transaction: TransactionEntity,
  ): TransactionResponseDto {
    const order = transaction.order;
    return {
      id: transaction.id,
      orderId: order?.id,
      amount: transaction.amount,
      type: transaction.type,
      status: transaction.status,
      gatewayName: transaction.gatewayName,
      gatewayTransactionId: transaction.gatewayTransactionId,
      gatewayRefId: transaction.gatewayRefId,
      description: transaction.description,
      cardNumber: transaction.cardNumber,
      cardHolderName: transaction.cardHolderName,
      responseCode: transaction.responseCode,
      responseMessage: transaction.responseMessage,
      completedAt: transaction.completedAt,
      created_at: transaction.created_at,
      updated_at: transaction.updated_at,
      orderStatus: order?.status,
      orderAmount: order?.amount,
      subscriptionPlanName:
        order?.productType === ProductType.SUBSCRIPTION
          ? order.productMetadata?.name
          : undefined,
      subscriptionPlanTier:
        order?.productType === ProductType.SUBSCRIPTION
          ? order.productMetadata?.tier
          : undefined,
      isWalletTopUp: order?.productType === ProductType.WALLET_TOPUP,
    };
  }
}
