import { HttpService } from '@nestjs/axios';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService, ConfigType } from '@nestjs/config';
import { AxiosError } from 'axios';
import { firstValueFrom } from 'rxjs';
import {
  ZibalRequestPaymentRequest,
  ZibalRequestPaymentResponse,
  ZibalVerifyRequest,
  ZibalVerifyResponse,
  ZibalRequestResultCode,
  ZibalPaymentStatus,
  getZibalStatusMessage,
} from '../dtos/zibal.dto';
import zibalConfig from '../zibal.config';
import {
  GatewayPaymentProvider,
  GatewayPaymentResponse,
  GatewayVerificationResponse,
} from '../interfaces/payment-provider.interface';
import { PaymentMethod, PaymentType } from '../enums/payment-method.enum';

@Injectable()
export class ZibalGatewayService implements GatewayPaymentProvider {
  private readonly logger = new Logger(ZibalGatewayService.name);

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
    @Inject(zibalConfig.KEY)
    private config: ConfigType<typeof zibalConfig>,
  ) {}

  getMethod(): PaymentMethod {
    return PaymentMethod.ZIBAL;
  }

  getType(): PaymentType {
    return PaymentType.GATEWAY;
  }

  async isAvailable(): Promise<boolean> {
    // Check explicit configuration first
    const hasMerchant = !!this.config.merchant;

    const nodeEnv = this.configService.get('NODE_ENV');

    // Available only if we have merchant and mock is not forced
    const available = hasMerchant;
    this.logger.log(
      `Zibal availability check => available: ${available}, hasMerchant: ${hasMerchant}, nodeEnv: ${nodeEnv}`,
    );
    return available;
  }

  /**
   * Initiate a payment request with Zibal
   * Step 1: Request a trackId from Zibal
   * Step 2: Redirect user to payment page using the trackId
   */
  async initiatePurchase(
    amount: number,
    clientReferenceNumber: string,
    description?: string,
    payerMobileNumber?: string,
  ): Promise<GatewayPaymentResponse> {
    // Zibal expects amount in Rials, but our system uses Tomans
    // Convert Tomans to Rials (1 Toman = 10 Rials)
    const amountInRials = amount * 10;

    const requestData: ZibalRequestPaymentRequest = {
      merchant: this.config.merchant,
      amount: amountInRials,
      callbackUrl: this.config.callbackUrl,
      description,
      orderId: clientReferenceNumber,
      mobile: payerMobileNumber,
    };

    try {
      this.logger.log(
        `Initiating Zibal purchase for clientRef: ${clientReferenceNumber}, amount: ${amount} Tomans (${amountInRials} Rials)`,
      );

      const response = await firstValueFrom(
        this.httpService.post<ZibalRequestPaymentResponse>(
          `${this.config.baseUrl}/v1/request`,
          requestData,
        ),
      );

      if (response.data.result !== ZibalRequestResultCode.SUCCESS) {
        this.logger.error(
          `Zibal request failed: ${response.data.message} (result: ${response.data.result})`,
        );
        throw new Error(
          `Zibal payment request failed: ${response.data.message}`,
        );
      }

      const trackId = response.data.trackId;
      // Zibal payment page URL: https://gateway.zibal.ir/start/{trackId}
      const pspSwitchingUrl = `${this.config.baseUrl}/start/${trackId}`;

      this.logger.log(
        `Zibal purchase initiated successfully for clientRef: ${clientReferenceNumber}. TrackId: ${trackId}`,
      );

      return {
        purchaseId: trackId.toString(),
        clientReferenceNumber,
        pspSwitchingUrl,
        expiresAt: new Date(Date.now() + 20 * 60 * 1000), // 20 minutes expiry (Zibal's timeout)
      };
    } catch (error) {
      this.logger.error(
        `Failed to initiate Zibal purchase for clientRef: ${clientReferenceNumber}:`,
        error instanceof AxiosError ? error.response?.data : error,
      );
      throw new Error('Failed to initiate Zibal purchase');
    }
  }

  /**
   * Verify a payment with Zibal
   * Called after callback to confirm the payment was successful
   */
  async verifyPurchase(trackId: string): Promise<GatewayVerificationResponse> {
    const verifyRequest: ZibalVerifyRequest = {
      merchant: this.config.merchant,
      trackId: parseInt(trackId, 10),
    };

    try {
      this.logger.log(`Verifying Zibal purchase: trackId=${trackId}`);

      const response = await firstValueFrom(
        this.httpService.post<ZibalVerifyResponse>(
          `${this.config.baseUrl}/v1/verify`,
          verifyRequest,
        ),
      );

      const { result, status, amount, refNumber, cardNumber, orderId, paidAt } =
        response.data;

      this.logger.log(
        `Zibal verification response for trackId: ${trackId}, result: ${result}, status: ${status}`,
      );

      // Determine verification status
      let verificationStatus: 'SUCCESSFUL' | 'FAILED' | 'UNVERIFIABLE';

      if (result === 100 && status === ZibalPaymentStatus.PAID_VERIFIED) {
        // Successfully verified
        verificationStatus = 'SUCCESSFUL';
      } else if (result === 201) {
        // Already verified - treat as successful (idempotent)
        verificationStatus = 'SUCCESSFUL';
        this.logger.warn(`Zibal payment ${trackId} was already verified`);
      } else if (
        status === ZibalPaymentStatus.PAID_NOT_VERIFIED &&
        result === 100
      ) {
        // Paid but not verified yet - this is the first verify call
        verificationStatus = 'SUCCESSFUL';
      } else if (result === 202) {
        // Order not paid or failed
        verificationStatus = 'FAILED';
      } else {
        // Any other case
        verificationStatus = 'FAILED';
      }

      // Convert amount from Rials to Tomans
      const amountInTomans = amount / 10;

      return {
        status: verificationStatus,
        refNum: refNumber,
        clientReferenceNumber: orderId || '',
        amount: amountInTomans,
        maskedPan: cardNumber,
        description: getZibalStatusMessage(status),
        timestamp: paidAt || new Date().toISOString(),
      };
    } catch (error) {
      this.logger.error(
        `Failed to verify Zibal purchase: trackId=${trackId}:`,
        error instanceof AxiosError ? error.response?.data : error,
      );

      // Return a failed verification response instead of throwing
      return {
        status: 'UNVERIFIABLE',
        clientReferenceNumber: '',
        amount: 0,
        timestamp: new Date().toISOString(),
        description: 'Verification request failed',
      };
    }
  }
}
