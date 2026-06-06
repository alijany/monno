import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ManualPaymentProvider,
  PaymentInstructions,
  PaymentReceiptSubmission,
  ManualPaymentResponse,
  PaymentVerificationData,
  PaymentVerificationResponse,
} from '../interfaces/payment-provider.interface';
import {
  PaymentMethod,
  PaymentType,
  PaymentVerificationStatus,
} from '../enums/payment-method.enum';
import { PaymentReceipt } from '../entities/payment-receipt.entity';
import { S3StorageService } from '../../../storage/s3-storage.service';
import { PaymentReceiptService } from '../services/payment.service.receipt';

@Injectable()
export class CardToCardService implements ManualPaymentProvider {
  private readonly logger = new Logger(CardToCardService.name);

  constructor(
    private readonly storageService: S3StorageService,
    private readonly configService: ConfigService,
    private readonly paymentReceiptService: PaymentReceiptService,
  ) {}

  getMethod(): PaymentMethod {
    return PaymentMethod.CARD_TO_CARD;
  }

  getType(): PaymentType {
    return PaymentType.MANUAL;
  }

  async isAvailable(): Promise<boolean> {
    // Card-to-card is always available if configured
    const cardNumber = this.configService.get<string>('CARD_TO_CARD_NUMBER');
    const accountHolder = this.configService.get<string>('CARD_TO_CARD_HOLDER');
    return !!(cardNumber && accountHolder);
  }

  async getPaymentInstructions(): Promise<PaymentInstructions> {
    const cardNumber = this.configService.get<string>('CARD_TO_CARD_NUMBER');
    const accountHolder = this.configService.get<string>('CARD_TO_CARD_HOLDER');
    const bankName = this.configService.get<string>(
      'CARD_TO_CARD_BANK',
      'بانک مقصد',
    );

    if (!cardNumber || !accountHolder) {
      throw new Error('Card-to-card payment method is not properly configured');
    }

    return {
      method: PaymentMethod.CARD_TO_CARD,
      instructions: `
        مراحل پرداخت کارت به کارت:
        1. مبلغ مورد نظر را به شماره کارت زیر واریز کنید
        2. عکس فیش واریزی یا اسکرین‌شات تراکنش را آپلود کنید
        3. منتظر تایید پرداخت توسط تیم ما باشید (حداکثر 24 ساعت)
      `,
      accountDetails: {
        cardNumber,
        accountHolder,
        bankName,
      },
      supportedFileTypes: [
        'image/jpeg',
        'image/png',
        'image/jpg',
        'application/pdf',
      ],
      maxFileSize: 5 * 1024 * 1024, // 5MB
      additionalNotes: 'لطفاً فیش واریزی را به صورت واضح و خوانا آپلود کنید.',
    };
  }

  async submitPaymentReceipt(
    receiptData: PaymentReceiptSubmission,
  ): Promise<ManualPaymentResponse> {
    try {
      // Upload receipt file to storage
      const fileName = `payment-receipts/card-to-card/${receiptData.clientReferenceNumber}/${receiptData.fileName}`;
      const receiptFileUrl = await this.storageService.uploadBuffer(
        receiptData.receiptFile,
        fileName,
        receiptData.fileType,
        'payment-receipts',
      );

      // Save receipt record to database
      const receipt = await this.paymentReceiptService.create({
        clientReferenceNumber: receiptData.clientReferenceNumber.toString(),
        amount: receiptData.amount,
        paymentMethod: PaymentMethod.CARD_TO_CARD,
        status: PaymentVerificationStatus.PENDING,
        receiptFileUrl,
        originalFileName: receiptData.fileName,
        fileType: receiptData.fileType,
        description: receiptData.description,
        paymentDate: receiptData.paymentDate,
        referenceNumber: receiptData.referenceNumber,
      });

      this.logger.log(
        `Card-to-card payment receipt submitted: ${receipt.id} for clientRef: ${receiptData.clientReferenceNumber}`,
      );

      return {
        receiptId: receipt.id,
        clientReferenceNumber: receiptData.clientReferenceNumber.toString(),
        status: PaymentVerificationStatus.PENDING,
        submittedAt: new Date(),
        reviewRequiredBy: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours
      };
    } catch (error) {
      this.logger.error(
        `Failed to submit card-to-card payment receipt:`,
        error,
      );
      throw new Error('Failed to submit payment receipt');
    }
  }

  async verifyPaymentReceipt(
    receiptId: number,
    verificationData: PaymentVerificationData,
  ): Promise<PaymentVerificationResponse> {
    const receipt = await this.paymentReceiptService.findOne(receiptId);

    if (!receipt) {
      throw new Error('Payment receipt not found');
    }

    if (receipt.status !== PaymentVerificationStatus.PENDING) {
      throw new Error('Payment receipt has already been processed');
    }

    try {
      // Update receipt with verification data
      receipt.status = verificationData.status;
      receipt.verifiedBy = verificationData.verifiedBy;
      receipt.verifiedAt = new Date();
      receipt.rejectionReason = verificationData.rejectionReason;
      receipt.verifiedAmount = verificationData.verifiedAmount;
      receipt.verificationNotes = verificationData.notes;

      await this.paymentReceiptService.persistAndFlush(receipt);

      this.logger.log(
        `Card-to-card payment receipt verified: ${receiptId}, status: ${verificationData.status}`,
      );

      return {
        receiptId,
        status: verificationData.status,
        verifiedAt: new Date(),
        verifiedBy: verificationData.verifiedBy,
        rejectionReason: verificationData.rejectionReason,
        amount: verificationData.verifiedAmount,
      };
    } catch (error) {
      this.logger.error(
        `Failed to verify card-to-card payment receipt:`,
        error,
      );
      throw new Error('Failed to verify payment receipt');
    }
  }

  async getPaymentReceipt(receiptId: number): Promise<PaymentReceipt | null> {
    return this.paymentReceiptService.findOne(receiptId);
  }

  async getPaymentReceiptsByClientRef(
    clientReferenceNumber: string,
  ): Promise<PaymentReceipt[]> {
    const [result] = await this.paymentReceiptService.findAll(
      {
        clientReferenceNumber,
        paymentMethod: PaymentMethod.CARD_TO_CARD,
      },
      {
        orderBy: { created_at: 'DESC' },
      },
    );

    return result;
  }
}
