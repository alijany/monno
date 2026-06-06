import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { S3StorageService } from '../../../storage/s3-storage.service';
import { PaymentReceipt } from '../entities/payment-receipt.entity';
import {
  PaymentMethod,
  PaymentType,
  PaymentVerificationStatus,
} from '../enums/payment-method.enum';
import {
  ManualPaymentProvider,
  ManualPaymentResponse,
  PaymentInstructions,
  PaymentReceiptSubmission,
  PaymentVerificationData,
  PaymentVerificationResponse,
} from '../interfaces/payment-provider.interface';
import { PaymentReceiptService } from '../services/payment.service.receipt';

@Injectable()
export class BankDepositService implements ManualPaymentProvider {
  private readonly logger = new Logger(BankDepositService.name);

  constructor(
    private readonly storageService: S3StorageService,
    private readonly configService: ConfigService,
    private readonly paymentReceiptService: PaymentReceiptService,
  ) {}

  getMethod(): PaymentMethod {
    return PaymentMethod.BANK_DEPOSIT;
  }

  getType(): PaymentType {
    return PaymentType.MANUAL;
  }

  async isAvailable(): Promise<boolean> {
    // Bank deposit is available if account details are configured
    const accountNumber = this.configService.get<string>(
      'BANK_DEPOSIT_ACCOUNT',
    );
    const iban = this.configService.get<string>('BANK_DEPOSIT_IBAN');
    const accountHolder = this.configService.get<string>('BANK_DEPOSIT_HOLDER');
    return !!(accountNumber && iban && accountHolder);
  }

  async getPaymentInstructions(): Promise<PaymentInstructions> {
    const accountNumber = this.configService.get<string>(
      'BANK_DEPOSIT_ACCOUNT',
    );
    const iban = this.configService.get<string>('BANK_DEPOSIT_IBAN');
    const accountHolder = this.configService.get<string>('BANK_DEPOSIT_HOLDER');
    const bankName = this.configService.get<string>(
      'BANK_DEPOSIT_BANK',
      'نام بانک',
    );

    if (!accountNumber || !iban || !accountHolder) {
      throw new Error('Bank deposit payment method is not properly configured');
    }

    return {
      method: PaymentMethod.BANK_DEPOSIT,
      instructions: `
        مراحل واریز به حساب بانکی:
        1. مبلغ مورد نظر را به حساب بانکی زیر واریز کنید
        2. فیش واریزی یا رسید بانکی را عکس‌برداری کنید
        3. عکس فیش را آپلود کنید
        4. منتظر تایید پرداخت توسط تیم ما باشید (حداکثر 24 ساعت)
      `,
      accountDetails: {
        accountNumber,
        iban,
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
      additionalNotes:
        'لطفاً فیش واریزی را به صورت واضح و کامل آپلود کنید تا شماره پیگیری قابل خوانش باشد.',
    };
  }

  async submitPaymentReceipt(
    receiptData: PaymentReceiptSubmission,
  ): Promise<ManualPaymentResponse> {
    try {
      // Upload receipt file to storage
      const fileName = `payment-receipts/bank-deposit/${receiptData.clientReferenceNumber}/${receiptData.fileName}`;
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
        paymentMethod: PaymentMethod.BANK_DEPOSIT,
        status: PaymentVerificationStatus.PENDING,
        receiptFileUrl,
        originalFileName: receiptData.fileName,
        fileType: receiptData.fileType,
        description: receiptData.description,
        paymentDate: receiptData.paymentDate,
        referenceNumber: receiptData.referenceNumber,
      });

      this.logger.log(
        `Bank deposit payment receipt submitted: ${receipt.id} for clientRef: ${receiptData.clientReferenceNumber}`,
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
        `Failed to submit bank deposit payment receipt:`,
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
        `Bank deposit payment receipt verified: ${receiptId}, status: ${verificationData.status}`,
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
        `Failed to verify bank deposit payment receipt:`,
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
        paymentMethod: PaymentMethod.BANK_DEPOSIT,
      },
      {
        orderBy: { created_at: 'DESC' },
      },
    );
    return result;
  }
}
