// Zibal Request DTOs

export interface ZibalRequestPaymentRequest {
  merchant: string;
  amount: number; // Amount in Rials
  callbackUrl: string;
  description?: string;
  orderId?: string; // Our client reference number
  mobile?: string;
  allowedCards?: string[];
  nationalCode?: string;
  checkMobileWithCard?: boolean;
  // Multiplexing (splitting payments) - optional
  multiplexingInfos?: ZibalMultiplexingInfo[];
}

export interface ZibalMultiplexingInfo {
  bankAccount?: string;
  subMerchantId?: string;
  amount: number;
  wagePayer?: boolean;
}

export interface ZibalRequestPaymentResponse {
  trackId: number;
  result: number; // 100 = success, see result codes
  message: string;
}

// Zibal Verify DTOs

export interface ZibalVerifyRequest {
  merchant: string;
  trackId: number;
}

export interface ZibalVerifyResponse {
  paidAt?: string; // ISO date format
  cardNumber?: string; // Masked card number
  status: number; // Payment status code
  amount: number; // Amount in Rials
  refNumber?: string; // Reference number (if successful)
  description?: string;
  orderId?: string; // Our client reference number
  result: number; // Request result code
  message: string;
}

// Zibal Inquiry DTOs

export interface ZibalInquiryRequest {
  merchant: string;
  trackId: number;
}

export interface ZibalInquiryResponse {
  createdAt?: string;
  paidAt?: string;
  verifiedAt?: string;
  cardNumber?: string;
  status: number;
  amount: number;
  refNumber?: string;
  description?: string;
  orderId?: string;
  wage?: number; // 0 = deducted from transaction, 1 = deducted from wallet
  result: number;
  message: string;
}

// Zibal Callback Query Parameters

export interface ZibalCallbackParams {
  trackId: string; // Zibal's payment session ID
  success: string; // '1' for success, '0' for failure
  status: string; // Payment status code
  orderId?: string; // Our client reference number (if sent in request)
}

// Zibal Result Codes (for request endpoint)
export enum ZibalRequestResultCode {
  SUCCESS = 100,
  MERCHANT_NOT_FOUND = 102,
  MERCHANT_INACTIVE = 103,
  MERCHANT_INVALID = 104,
  AMOUNT_TOO_LOW = 105, // Must be > 1000 Rials
  CALLBACK_URL_INVALID = 106,
  AMOUNT_EXCEEDS_LIMIT = 113,
  NATIONAL_CODE_INVALID = 114,
  IP_NOT_REGISTERED = 115,
}

// Zibal Verify Result Codes
export enum ZibalVerifyResultCode {
  SUCCESS = 100,
  MERCHANT_NOT_FOUND = 102,
  MERCHANT_INACTIVE = 103,
  MERCHANT_INVALID = 104,
  ALREADY_VERIFIED = 201,
  ORDER_NOT_PAID = 202,
  TRACK_ID_INVALID = 203,
}

// Zibal Payment Status Codes
export enum ZibalPaymentStatus {
  PENDING = -1,
  INTERNAL_ERROR = -2,
  PAID_VERIFIED = 1,
  PAID_NOT_VERIFIED = 2,
  CANCELLED_BY_USER = 3,
  INVALID_CARD_NUMBER = 4,
  INSUFFICIENT_BALANCE = 5,
  WRONG_PASSWORD = 6,
  REQUEST_LIMIT_EXCEEDED = 7,
  DAILY_PAYMENT_COUNT_EXCEEDED = 8,
  DAILY_PAYMENT_AMOUNT_EXCEEDED = 9,
  INVALID_CARD_ISSUER = 10,
  SWITCH_ERROR = 11,
  CARD_NOT_ACCESSIBLE = 12,
  REFUNDED = 15,
  REFUND_IN_PROGRESS = 16,
  REVERSED = 18,
  INVALID_MERCHANT = 21,
}

// Helper function to get human-readable status message
export function getZibalStatusMessage(status: number): string {
  const statusMessages: Record<number, string> = {
    [-1]: 'در انتظار پرداخت',
    [-2]: 'خطای داخلی',
    [1]: 'پرداخت موفق - تأیید شده',
    [2]: 'پرداخت موفق - تأیید نشده',
    [3]: 'لغو شده توسط کاربر',
    [4]: 'شماره کارت نامعتبر',
    [5]: 'موجودی حساب کافی نمی‌باشد',
    [6]: 'رمز وارد شده اشتباه است',
    [7]: 'تعداد درخواست‌ها بیش از حد مجاز',
    [8]: 'تعداد پرداخت اینترنتی روزانه بیش از حد مجاز',
    [9]: 'مبلغ پرداخت اینترنتی روزانه بیش از حد مجاز',
    [10]: 'صادرکننده کارت نامعتبر',
    [11]: 'خطای سوییچ',
    [12]: 'کارت قابل دسترسی نمی‌باشد',
    [15]: 'تراکنش استرداد شده',
    [16]: 'تراکنش در حال استرداد',
    [18]: 'تراکنش ریورس شده',
    [21]: 'پذیرنده نامعتبر است',
  };
  return statusMessages[status] || `وضعیت نامشخص (${status})`;
}

// Helper function to get result code message
export function getZibalResultMessage(result: number): string {
  const resultMessages: Record<number, string> = {
    [100]: 'با موفقیت تأیید شد',
    [102]: 'merchant یافت نشد',
    [103]: 'merchant غیرفعال',
    [104]: 'merchant نامعتبر',
    [105]: 'مبلغ باید بزرگتر از ۱۰۰۰ ریال باشد',
    [106]: 'callbackUrl نامعتبر',
    [113]: 'مبلغ تراکنش از سقف مجاز بیشتر است',
    [114]: 'کد ملی نامعتبر',
    [115]: 'IP در پنل کاربری ثبت نشده',
    [201]: 'قبلاً تأیید شده',
    [202]: 'سفارش پرداخت نشده یا ناموفق بوده',
    [203]: 'trackId نامعتبر',
  };
  return resultMessages[result] || `خطای نامشخص (${result})`;
}
