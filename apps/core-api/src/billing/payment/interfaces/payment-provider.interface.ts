import {
  PaymentMethod,
  PaymentType,
  PaymentVerificationStatus,
} from '../enums/payment-method.enum';

// Base payment provider interface
export interface PaymentProvider {
  getMethod(): PaymentMethod;
  getType(): PaymentType;
  isAvailable(): Promise<boolean>;
}

// Gateway-based payment provider (like Jibit)
export interface GatewayPaymentProvider extends PaymentProvider {
  initiatePurchase(
    amount: number,
    clientReferenceNumber: string,
    description?: string,
    payerMobileNumber?: string,
  ): Promise<GatewayPaymentResponse>;

  verifyPurchase(
    purchaseId: string,
    gatewayTransactionId?: string,
    clientRefId?: string,
  ): Promise<GatewayVerificationResponse>;
}

// Manual payment provider (Card-to-Card, Bank Deposit)
export interface ManualPaymentProvider extends PaymentProvider {
  getPaymentInstructions(): Promise<PaymentInstructions>;

  submitPaymentReceipt(
    receiptData: PaymentReceiptSubmission,
  ): Promise<ManualPaymentResponse>;

  verifyPaymentReceipt(
    receiptId: number,
    verificationData: PaymentVerificationData,
  ): Promise<PaymentVerificationResponse>;
}

// Response interfaces
export interface GatewayPaymentResponse {
  purchaseId: string;
  clientReferenceNumber: string;
  pspSwitchingUrl: string;
  expiresAt?: Date;
}

export interface GatewayVerificationResponse {
  status: 'SUCCESSFUL' | 'FAILED' | 'UNVERIFIABLE';
  refNum?: string;
  clientReferenceNumber: string;
  amount: number;
  wage?: number;
  maskedPan?: string;
  hashedPan?: string;
  description?: string;
  additionalData?: string;
  timestamp: string;
}

export interface ManualPaymentResponse {
  receiptId: number;
  clientReferenceNumber: string;
  status: PaymentVerificationStatus;
  submittedAt: Date;
  reviewRequiredBy?: Date;
}

export interface PaymentVerificationResponse {
  receiptId: number;
  status: PaymentVerificationStatus;
  verifiedAt: Date;
  verifiedBy?: number;
  rejectionReason?: string;
  amount?: number;
}

// Input interfaces
export interface PaymentInstructions {
  method: PaymentMethod;
  instructions: string;
  accountDetails?: {
    accountNumber?: string;
    iban?: string;
    cardNumber?: string;
    accountHolder?: string;
    bankName?: string;
  };
  supportedFileTypes: string[];
  maxFileSize: number;
  additionalNotes?: string;
}

export interface PaymentReceiptSubmission {
  clientReferenceNumber: number;
  amount: number;
  receiptFile: Buffer;
  fileName: string;
  fileType: string;
  description?: string;
  paymentDate?: Date;
  referenceNumber?: string; // Bank reference number or card transaction ID
}

export interface PaymentVerificationData {
  status: PaymentVerificationStatus;
  verifiedBy: number;
  rejectionReason?: string;
  verifiedAmount?: number;
  notes?: string;
}

// Legacy interface for backward compatibility
export interface LegacyPaymentProvider {
  initiatePurchase(
    amount: number,
    clientReferenceNumber: string,
    description?: string,
    payerMobileNumber?: string,
  ): Promise<{
    purchaseId: string;
    clientReferenceNumber: string;
    pspSwitchingUrl: string;
  }>;

  verifyPurchase(purchaseId: string): Promise<{
    status: 'SUCCESSFUL' | 'FAILED' | 'UNVERIFIABLE';
    refNum?: string;
    clientReferenceNumber: string;
    amount: number;
    wage?: number;
    maskedPan?: string;
    hashedPan?: string;
    description?: string;
    additionalData?: string;
    timestamp: string;
  }>;
}
