import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  GatewayPaymentProvider,
  GatewayPaymentResponse,
  GatewayVerificationResponse,
} from '../interfaces/payment-provider.interface';
import { PaymentMethod, PaymentType } from '../enums/payment-method.enum';

@Injectable()
export class MockGatewayService implements GatewayPaymentProvider {
  private readonly logger = new Logger(MockGatewayService.name);
  private readonly purchaseMap = new Map<string, string>(); // Map purchaseId to clientReferenceNumber

  constructor(private readonly configService: ConfigService) {}

  getMethod(): PaymentMethod {
    return PaymentMethod.MOCK;
  }

  getType(): PaymentType {
    return PaymentType.GATEWAY;
  }

  async isAvailable(): Promise<boolean> {
    const nodeEnv = this.configService.get('NODE_ENV');
    const useMockPayment =
      this.configService.get('USE_MOCK_PAYMENT', 'false') === 'true';
    return nodeEnv === 'development' || useMockPayment;
  }

  async initiatePurchase(
    amount: number,
    clientReferenceNumber: string,
    // description?: string,
    // payerMobileNumber?: string,
  ): Promise<GatewayPaymentResponse> {
    const mockPurchaseId = `mock_${Date.now()}_${Math.random()
      .toString(36)
      .substring(7)}`;

    // Store the mapping
    this.purchaseMap.set(mockPurchaseId, clientReferenceNumber);

    this.logger.log(
      `Mock payment initiated for clientRef: ${clientReferenceNumber}, amount: ${amount}`,
    );

    // Simulate payment gateway redirect URL
    const baseUrl = this.configService.get<string>(
      'MOCK_PAYMENT_BASE_URL',
      'http://localhost:4000/api/v1',
    );
    const mockRedirectUrl = `${baseUrl}/dev/mock-payment?purchaseId=${mockPurchaseId}&clientRef=${clientReferenceNumber}&amount=${amount}`;

    return {
      purchaseId: mockPurchaseId,
      clientReferenceNumber,
      pspSwitchingUrl: mockRedirectUrl,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000), // 15 minutes
    };
  }

  async verifyPurchase(
    purchaseId: string,
  ): Promise<GatewayVerificationResponse> {
    const clientReferenceNumber = this.purchaseMap.get(purchaseId);

    if (!clientReferenceNumber) {
      this.logger.warn(`Mock purchase not found: ${purchaseId}`);
      return {
        status: 'UNVERIFIABLE',
        clientReferenceNumber: 'unknown',
        amount: 0,
        timestamp: new Date().toISOString(),
      };
    }

    // Simulate successful payment verification
    this.logger.log(`Mock payment verified for purchaseId: ${purchaseId}`);

    return {
      status: 'SUCCESSFUL',
      refNum: `mock_ref_${Date.now()}`,
      clientReferenceNumber,
      amount: 10000, // Mock amount
      timestamp: new Date().toISOString(),
    };
  }
}
