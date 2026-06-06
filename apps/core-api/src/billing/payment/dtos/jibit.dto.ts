export interface JibitAuthResponse {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface JibitPurchaseRequest {
  amount: number;
  clientReferenceNumber: string;
  description?: string;
  payerMobileNumber?: string;
  callbackUrl: string;
  additionalData?: string;
  currency?: 'IRT' | 'IRR';
}

export interface JibitPurchaseResponse {
  purchaseId: string;
  clientReferenceNumber: string;
  pspSwitchingUrl: string;
}

export interface JibitVerifyRequest {
  clientReferenceNumber: string;
  // refNum: string; // Jibit sends this in the callback, not in the body of verify request to them
}

export interface JibitVerifyResponse {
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

export interface JibitCallbackParams {
  orderId: string; // This is Jibit's purchaseId
  status: string; // 'SUCCESSFUL' or 'FAILED'
  refNum?: string;
  clientReferenceNumber: string; // Our internal transaction ID
  environment?: 'sandbox';
}
