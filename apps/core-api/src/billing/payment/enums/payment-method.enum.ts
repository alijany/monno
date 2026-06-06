export enum PaymentMethod {
  JIBIT = 'jibit',
  ZIBAL = 'zibal',
  CARD_TO_CARD = 'card_to_card',
  BANK_DEPOSIT = 'bank_deposit',
  MOCK = 'mock', // For development/testing
}

export enum PaymentType {
  GATEWAY = 'gateway', // Online payment gateways like Jibit
  MANUAL = 'manual', // Manual payments requiring verification
}

export enum PaymentVerificationStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  REQUIRES_REVIEW = 'requires_review',
}
