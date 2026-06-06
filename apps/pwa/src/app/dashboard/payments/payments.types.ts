
// Payment receipt statuses matching backend
export enum PaymentReceiptStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  REQUIRES_REVIEW = 'requires_review',
}

// Payment methods matching backend
export enum PaymentMethod {
  JIBIT = 'jibit',
  ZIBAL = 'zibal',
  CARD_TO_CARD = 'card_to_card',
  BANK_DEPOSIT = 'bank_deposit',
  MOCK = 'mock',
}

export interface PaymentReceipt {
  id: number;
  clientReferenceNumber: number;
  amount: number;
  paymentMethod: PaymentMethod;
  status: PaymentReceiptStatus;
  receiptFileUrl?: string;
  originalFileName?: string;
  fileType?: string;
  description?: string;
  paymentDate?: string;
  referenceNumber?: string;
  createdAt: string;
  updatedAt: string;
  verifiedAt?: string;
  verifiedBy?: number;
  rejectionReason?: string;
  verifiedAmount?: number;
  verificationNotes?: string;
  // User information
  userId?: string;
  userName?: string;
  userPhone?: string;
}

export interface GetPaymentReceiptsResponse {
  items: PaymentReceipt[];
  meta: {
    total: number;
    page: number;
    limit: number;
    pageCount: number;
  };
}

export interface PaymentReceiptFilterDto {
  page?: number;
  limit?: number;
  status?: PaymentReceiptStatus | null;
  paymentMethod?: PaymentMethod | null;
}

export interface VerifyPaymentReceiptDto {
  receiptId: number;
  clientReferenceId: number;
  status: PaymentReceiptStatus.APPROVED | PaymentReceiptStatus.REJECTED | PaymentReceiptStatus.REQUIRES_REVIEW;
  rejectionReason?: string;
  verifiedAmount?: number;
  method: PaymentMethod;
  notes?: string;
}

export const paymentMethodNames: Record<PaymentMethod, string> = {
  [PaymentMethod.JIBIT]: 'جیبیت',
  [PaymentMethod.ZIBAL]: 'زیبال',
  [PaymentMethod.CARD_TO_CARD]: 'کارت به کارت',
  [PaymentMethod.BANK_DEPOSIT]: 'واریز بانکی',
  [PaymentMethod.MOCK]: 'تستی',
};

export const paymentReceiptStatusNames: Record<PaymentReceiptStatus, string> = {
  [PaymentReceiptStatus.PENDING]: 'در انتظار',
  [PaymentReceiptStatus.APPROVED]: 'تایید شده',
  [PaymentReceiptStatus.REJECTED]: 'رد شده',
  [PaymentReceiptStatus.REQUIRES_REVIEW]: 'نیاز به بررسی',
};