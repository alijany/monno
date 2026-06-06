import { Entity, Enum, Index, Property } from '@mikro-orm/core';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import {
  PaymentMethod,
  PaymentVerificationStatus,
} from '../enums/payment-method.enum';

@Entity()
@Index({ properties: ['clientReferenceNumber'] })
@Index({ properties: ['status'] })
@Index({ properties: ['paymentMethod'] })
export class PaymentReceipt extends BaseEntity {
  @Property()
  clientReferenceNumber: string;

  @Property({ type: 'decimal', precision: 12, scale: 2 })
  amount: number;

  @Property({ type: 'decimal', precision: 12, scale: 2, nullable: true })
  verifiedAmount?: number;

  @Enum(() => PaymentMethod)
  paymentMethod: PaymentMethod;

  @Enum(() => PaymentVerificationStatus)
  status: PaymentVerificationStatus = PaymentVerificationStatus.PENDING;

  @Property()
  receiptFileUrl: string;

  @Property()
  originalFileName: string;

  @Property()
  fileType: string;

  @Property({ nullable: true })
  description?: string;

  @Property({ type: 'timestamp', nullable: true })
  paymentDate?: Date;

  @Property({ nullable: true })
  referenceNumber?: string;

  @Property({ nullable: true })
  verifiedBy?: number;

  @Property({ type: 'timestamp', nullable: true })
  verifiedAt?: Date;

  @Property({ nullable: true })
  rejectionReason?: string;

  @Property({ type: 'text', nullable: true })
  verificationNotes?: string;

  @Property({ type: 'json', nullable: true })
  metadata?: any;
}
