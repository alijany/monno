import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PaymentMethod, PaymentType } from '../enums/payment-method.enum';
import {
  GatewayPaymentProvider,
  GatewayPaymentResponse,
  ManualPaymentProvider,
  ManualPaymentResponse,
  PaymentInstructions,
  PaymentProvider,
  PaymentReceiptSubmission,
  PaymentVerificationData,
  PaymentVerificationResponse,
} from '../interfaces/payment-provider.interface';
import { BankDepositService } from '../providers/bank-deposit.service';
import { CardToCardService } from '../providers/card-to-card.service';
import { JibitGatewayService } from '../providers/jibit-gateway.service';
import { MockGatewayService } from '../providers/mock-gateway.service';
import { ZibalGatewayService } from '../providers/zibal-gateway.service';

@Injectable()
export class PaymentService {
  private readonly logger = new Logger(PaymentService.name);
  private readonly providers = new Map<PaymentMethod, PaymentProvider>();

  constructor(
    private readonly configService: ConfigService,
    private readonly jibitGatewayService: JibitGatewayService,
    private readonly zibalGatewayService: ZibalGatewayService,
    private readonly mockGatewayService: MockGatewayService,
    private readonly cardToCardService: CardToCardService,
    private readonly bankDepositService: BankDepositService,
  ) {
    this.initializeProviders();
  }

  private initializeProviders() {
    this.providers.set(PaymentMethod.JIBIT, this.jibitGatewayService);
    this.providers.set(PaymentMethod.ZIBAL, this.zibalGatewayService);
    this.providers.set(PaymentMethod.MOCK, this.mockGatewayService);
    this.providers.set(PaymentMethod.CARD_TO_CARD, this.cardToCardService);
    this.providers.set(PaymentMethod.BANK_DEPOSIT, this.bankDepositService);
  }

  async getAvailablePaymentMethods(): Promise<
    {
      method: PaymentMethod;
      type: PaymentType;
      available: boolean;
    }[]
  > {
    const methods = [];

    for (const [method, provider] of this.providers) {
      const available = await provider.isAvailable();
      methods.push({
        method,
        type: provider.getType(),
        available,
      });
    }

    return methods;
  }

  async getPaymentInstructions(
    method: PaymentMethod,
  ): Promise<PaymentInstructions> {
    const provider = this.providers.get(method);

    if (!provider) {
      throw new BadRequestException(
        `Payment method ${method} is not supported`,
      );
    }

    if (provider.getType() !== PaymentType.MANUAL) {
      throw new BadRequestException(
        `Payment method ${method} does not require manual instructions`,
      );
    }

    const manualProvider = provider as ManualPaymentProvider;
    const available = await provider.isAvailable();

    if (!available) {
      throw new BadRequestException(
        `Payment method ${method} is not available`,
      );
    }

    return manualProvider.getPaymentInstructions();
  }

  async initiateGatewayPayment(
    method: PaymentMethod,
    amount: number,
    clientReferenceNumber: string,
    description?: string,
    payerMobileNumber?: string,
  ): Promise<GatewayPaymentResponse> {
    const provider = this.providers.get(method);

    if (!provider) {
      throw new BadRequestException(
        `Payment method ${method} is not supported`,
      );
    }

    if (provider.getType() !== PaymentType.GATEWAY) {
      throw new BadRequestException(
        `Payment method ${method} is not a gateway payment method`,
      );
    }

    const gatewayProvider = provider as GatewayPaymentProvider;
    const available = await provider.isAvailable();

    if (!available) {
      throw new BadRequestException(
        `Payment method ${method} is not available`,
      );
    }

    this.logger.log(
      `Initiating gateway payment via ${method} for clientRef: ${clientReferenceNumber}`,
    );

    return gatewayProvider.initiatePurchase(
      amount,
      clientReferenceNumber,
      description,
      payerMobileNumber,
    );
  }

  async verifyGatewayPayment(
    method: PaymentMethod,
    purchaseId: string,
    gatewayTransactionId?: string,
    clientRefId?: string,
  ) {
    const provider = this.providers.get(method);

    if (!provider) {
      throw new BadRequestException(
        `Payment method ${method} is not supported`,
      );
    }

    if (provider.getType() !== PaymentType.GATEWAY) {
      throw new BadRequestException(
        `Payment method ${method} is not a gateway payment method`,
      );
    }

    const gatewayProvider = provider as GatewayPaymentProvider;

    this.logger.log(
      `Verifying gateway payment via ${method} for purchaseId: ${purchaseId}`,
    );

    return gatewayProvider.verifyPurchase(
      purchaseId,
      gatewayTransactionId,
      clientRefId,
    );
  }

  async submitManualPaymentReceipt(
    method: PaymentMethod,
    receiptData: PaymentReceiptSubmission,
  ): Promise<ManualPaymentResponse> {
    const provider = this.providers.get(method);

    if (!provider) {
      throw new BadRequestException(
        `Payment method ${method} is not supported`,
      );
    }

    if (provider.getType() !== PaymentType.MANUAL) {
      throw new BadRequestException(
        `Payment method ${method} is not a manual payment method`,
      );
    }

    const manualProvider = provider as ManualPaymentProvider;
    const available = await provider.isAvailable();

    if (!available) {
      throw new BadRequestException(
        `Payment method ${method} is not available`,
      );
    }

    this.logger.log(
      `Submitting manual payment receipt via ${method} for clientRef: ${receiptData.clientReferenceNumber}`,
    );

    return manualProvider.submitPaymentReceipt(receiptData);
  }

  async verifyManualPaymentReceipt(
    method: PaymentMethod,
    receiptId: number,
    verificationData: PaymentVerificationData,
  ): Promise<PaymentVerificationResponse> {
    const provider = this.providers.get(method);

    if (!provider) {
      throw new BadRequestException(
        `Payment method ${method} is not supported`,
      );
    }

    if (provider.getType() !== PaymentType.MANUAL) {
      throw new BadRequestException(
        `Payment method ${method} is not a manual payment method`,
      );
    }

    const manualProvider = provider as ManualPaymentProvider;

    this.logger.log(
      `Verifying manual payment receipt via ${method} for receiptId: ${receiptId}`,
    );

    return manualProvider.verifyPaymentReceipt(receiptId, verificationData);
  }

  // Legacy method for backward compatibility
  async getLegacyPaymentProvider(): Promise<GatewayPaymentProvider> {
    const nodeEnv = this.configService.get('NODE_ENV');
    const useMockPayment =
      this.configService.get('USE_MOCK_PAYMENT', 'false') === 'true';

    if (nodeEnv === 'development' || useMockPayment) {
      return this.mockGatewayService;
    }

    return this.jibitGatewayService;
  }

  getProvider(method: PaymentMethod): PaymentProvider | undefined {
    return this.providers.get(method);
  }
}
