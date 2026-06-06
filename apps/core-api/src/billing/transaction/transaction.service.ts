import { EntityRepository, ObjectQuery } from '@mikro-orm/core';
import { InjectRepository } from '@mikro-orm/nestjs/mikro-orm.common';
import { Injectable } from '@nestjs/common';
import { BaseRepositoryService } from 'src/libs/orm/orm.repository.service.base';
import { OrderEntity } from 'src/billing/order/order.entity';
import { TransactionStatus, TransactionType } from './transaction.constants';
import { TransactionEntity } from './transaction.entity';

@Injectable()
export class TransactionService extends BaseRepositoryService<TransactionEntity> {
  constructor(
    @InjectRepository(TransactionEntity)
    protected repository: EntityRepository<TransactionEntity>,
  ) {
    super(repository);
  }

  /**
   * Find all transactions for a user
   * @param userId User ID
   * @param additionalFilters Additional filters
   * @returns List of transactions
   */
  async findUserTransactions(
    userId: number,
    additionalFilters: ObjectQuery<TransactionEntity> = {},
  ): Promise<TransactionEntity[]> {
    const [result] = await this.findAll(
      { order: { customer: userId }, ...additionalFilters },
      { orderBy: { created_at: 'DESC' } },
    );
    return result;
  }

  /**
   * Find all transactions for an order
   * @param filters filters to apply
   * @returns List of transactions
   */
  async findOrderTransactions(filters: ObjectQuery<TransactionEntity> = {}) {
    return this.findAll(filters, {
      orderBy: { created_at: 'DESC' },
    });
  }

  /**
   * Update transaction status
   * @param id Transaction ID
   * @param status New status
   * @param additionalData Additional data to update
   * @returns Updated transaction
   */
  async updateTransactionStatus(
    id: number,
    status: TransactionStatus,
    additionalData: Partial<TransactionEntity> = {},
  ): Promise<TransactionEntity> {
    const transaction = await this.updateOne(
      { id },
      {
        status,
        completedAt:
          status === TransactionStatus.SUCCESSFUL ? new Date() : undefined,
        ...additionalData,
      },
    );
    return transaction;
  }

  /**
   * Create a payment transaction for an order
   * @param order Order being paid for
   * @param amount Payment amount
   * @param gatewayData Gateway-related data
   * @returns Created transaction
   */
  async createPaymentTransaction(
    order: OrderEntity,
    amount: number,
    gatewayData?: {
      gatewayName?: string;
      gatewayTransactionId?: string;
      gatewayRefId?: string;
      metaData?: Record<string, any>;
    },
  ): Promise<TransactionEntity> {
    return this.create({
      order: order,
      amount,
      type: TransactionType.PAYMENT,
      status: TransactionStatus.PENDING,
      gatewayName: gatewayData?.gatewayName,
      gatewayTransactionId: gatewayData?.gatewayTransactionId,
      gatewayRefId: gatewayData?.gatewayRefId,
      metaData: gatewayData?.metaData,
    });
  }

  /**
   * Create a refund transaction for an order
   * @param order Order being refunded
   * @param amount Refund amount
   * @param description Reason for refund
   * @param gatewayData Gateway-related data
   * @returns Created transaction
   */
  async createRefundTransaction(
    order: OrderEntity,
    amount: number,
    description?: string,
    gatewayData?: {
      gatewayName?: string;
      gatewayTransactionId?: string;
      gatewayRefId?: string;
      metaData?: Record<string, any>;
    },
  ): Promise<TransactionEntity> {
    return this.create({
      order: order,
      amount,
      type: TransactionType.REFUND,
      status: TransactionStatus.PENDING,
      description,
      gatewayName: gatewayData?.gatewayName,
      gatewayTransactionId: gatewayData?.gatewayTransactionId,
      gatewayRefId: gatewayData?.gatewayRefId,
      metaData: gatewayData?.metaData,
    });
  }
}
