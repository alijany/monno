import { Injectable, NotFoundException } from '@nestjs/common';
import { OrderService } from './order.service';
import { OrderStatus } from './order.constanst';
import { TransactionStatus } from '../transaction/transaction.constants';

export interface OrderReceiptData {
  // Company/Organization information
  companyName: string;
  companyRegistrationNumber: string;
  companyPhone: string;
  companyEmail: string;
  companyWebsite: string;

  // Receipt information
  receiptNumber: string;

  // Order information
  orderId: number;
  amount: number;
  orderDate: Date;

  // Payment information
  transactionReference?: string;
  paymentGateway?: string;

  // Customer information
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;

  // Optional fields
  note?: string;
}

@Injectable()
export class OrderReceiptService {
  constructor(private readonly orderService: OrderService) {}

  async generateReceiptData(
    orderId: number,
    userId: number,
  ): Promise<OrderReceiptData> {
    // For authenticated users, verify ownership
    const order = await this.orderService.findOne(
      {
        id: orderId,
        customer: userId,
      },
      { populate: ['customer'] as never },
    );

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    // Only generate receipts for successful orders
    if (order.status !== OrderStatus.SUCCESSFUL) {
      throw new NotFoundException('Receipt not available for this order');
    }

    // Get transaction details if available
    const transactions = await order.transactions.loadItems();
    const successfulTransaction = transactions.find(
      (t) => t.status === TransactionStatus.SUCCESSFUL,
    );

    return {
      // Company information (hardcoded for now, could be moved to config)
      // TODO: add company info to config
      companyName: 'مونو',
      companyRegistrationNumber: '1115',
      companyPhone: '013-33352174',
      companyEmail: 'info@monno.ir',
      companyWebsite: 'https://monno.ir',

      // Receipt information
      receiptNumber: `RCP-${order.id}`,

      // Order information
      orderId: order.id,
      amount: order.amount,
      orderDate: order.created_at,

      // Payment information
      transactionReference: successfulTransaction?.gatewayRefId,
      paymentGateway: successfulTransaction?.gatewayName,

      // Customer information
      customerName: order.customer?.name,
      customerPhone: order.customer?.phone,
    };
  }
}
