import { HttpService } from '@nestjs/axios';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ConfigType } from '@nestjs/config';
import { AxiosError } from 'axios';
import { firstValueFrom } from 'rxjs';
import {
  JibitAuthResponse,
  JibitPurchaseRequest,
  JibitPurchaseResponse,
  JibitVerifyResponse,
} from '../dtos/jibit.dto';
import jibitConfig from '../jibit.config';
import {
  GatewayPaymentProvider,
  GatewayPaymentResponse,
  GatewayVerificationResponse,
} from '../interfaces/payment-provider.interface';
import { PaymentMethod, PaymentType } from '../enums/payment-method.enum';

@Injectable()
export class JibitGatewayService implements GatewayPaymentProvider {
  private readonly logger = new Logger(JibitGatewayService.name);
  private token: string | null = null;
  private tokenExpiryTime: number | null = null;

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
    @Inject(jibitConfig.KEY)
    private config: ConfigType<typeof jibitConfig>,
  ) {}

  getMethod(): PaymentMethod {
    return PaymentMethod.JIBIT;
  }

  getType(): PaymentType {
    return PaymentType.GATEWAY;
  }

  async isAvailable(): Promise<boolean> {
    // Check explicit configuration first
    const hasCredentials = !!(this.config.apiKey && this.config.secretKey);

    // Respect the USE_MOCK_PAYMENT flag (if true, disable real gateway usage)
    const useMockPayment =
      this.configService.get('USE_MOCK_PAYMENT', 'false') === 'true';

    const nodeEnv = this.configService.get('NODE_ENV');

    // Available only if we have credentials and mock is not forced
    const available = hasCredentials && !useMockPayment;
    this.logger.log(
      `Jibit availability check => available: ${available}, hasCredentials: ${hasCredentials}, nodeEnv: ${nodeEnv}, useMockPayment: ${useMockPayment}`,
    );
    return available;
  }

  private async getAuthToken(): Promise<string> {
    if (
      this.token &&
      this.tokenExpiryTime &&
      Date.now() < this.tokenExpiryTime
    ) {
      return this.token;
    }

    try {
      const response = await firstValueFrom(
        this.httpService.post<JibitAuthResponse>(
          `${this.config.baseUrl}/tokens`,
          {
            apiKey: this.config.apiKey,
            secretKey: this.config.secretKey,
          },
        ),
      );
      this.token = response.data.accessToken;
      // Set expiry time a bit earlier to be safe
      this.tokenExpiryTime = Date.now() + (response.data.expiresIn - 60) * 1000;
      this.logger.log('Successfully obtained Jibit auth token.');
      return this.token;
    } catch (error) {
      this.logger.error(
        'Failed to get Jibit auth token:',
        error instanceof AxiosError ? error.response?.data : error,
      );
      throw new Error('Failed to authenticate with Jibit');
    }
  }

  async initiatePurchase(
    amount: number,
    clientReferenceNumber: string,
    description?: string,
    payerMobileNumber?: string,
  ): Promise<GatewayPaymentResponse> {
    const token = await this.getAuthToken();
    const purchaseData: JibitPurchaseRequest = {
      amount,
      clientReferenceNumber,
      description,
      payerMobileNumber,
      callbackUrl: this.config.callbackUrl,
      currency: 'IRT',
    };

    try {
      this.logger.log(
        `Initiating Jibit purchase for clientRef: ${clientReferenceNumber}, amount: ${amount}`,
      );

      const response = await firstValueFrom(
        this.httpService.post<JibitPurchaseResponse>(
          `${this.config.baseUrl}/purchases`,
          purchaseData,
          {
            headers: { Authorization: `Bearer ${token}` },
          },
        ),
      );

      this.logger.log(
        `Jibit purchase initiated successfully for clientRef: ${clientReferenceNumber}. Purchase ID: ${response.data.purchaseId}`,
      );

      return {
        purchaseId: response.data.purchaseId,
        clientReferenceNumber: response.data.clientReferenceNumber,
        pspSwitchingUrl: response.data.pspSwitchingUrl,
        expiresAt: new Date(Date.now() + 15 * 60 * 1000), // 15 minutes expiry
      };
    } catch (error) {
      this.logger.error(
        `Failed to initiate Jibit purchase for clientRef: ${clientReferenceNumber}:`,
        error instanceof AxiosError ? error.response?.data : error,
      );
      throw new Error('Failed to initiate Jibit purchase');
    }
  }

  async verifyPurchase(
    purchaseId: string,
  ): Promise<GatewayVerificationResponse> {
    const token = await this.getAuthToken();

    try {
      this.logger.log(`Verifying Jibit purchase: ${purchaseId}`);

      const response = await firstValueFrom(
        this.httpService.get<JibitVerifyResponse>(
          `${this.config.baseUrl}/purchases/${purchaseId}/verify`,
          {
            headers: { Authorization: `Bearer ${token}` },
          },
        ),
      );

      this.logger.log(
        `Jibit verification completed for purchaseId: ${purchaseId}, status: ${response.data.status}`,
      );

      return response.data;
    } catch (error) {
      this.logger.error(
        `Failed to verify Jibit purchase: ${purchaseId}:`,
        error instanceof AxiosError ? error.response?.data : error,
      );
      throw new Error('Failed to verify Jibit purchase');
    }
  }
}
