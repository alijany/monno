import {
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsDateString,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { PaymentMethod } from '../enums/payment-method.enum';
import { PaymentVerificationStatus } from '../enums/payment-method.enum';

export class GetPaymentInstructionsDto {
  @IsEnum(PaymentMethod)
  @IsNotEmpty()
  method: PaymentMethod;
}

export class SubmitPaymentReceiptDto {
  @IsNumber()
  @IsNotEmpty()
  clientReferenceNumber: number;

  @IsNumber()
  @Min(1000)
  amount: number;

  @IsString()
  @IsOptional()
  description?: string;

  @IsDateString()
  @IsOptional()
  paymentDate?: string;

  @IsString()
  @IsOptional()
  referenceNumber?: string;

  @IsEnum(PaymentMethod)
  @IsNotEmpty()
  method: PaymentMethod;
}

export class VerifyPaymentReceiptDto {
  @IsNumber()
  @IsNotEmpty()
  receiptId: number;

  @IsNumber()
  @IsNotEmpty()
  clientReferenceId: number;

  @IsEnum(['approved', 'rejected', 'requires_review'])
  @IsNotEmpty()
  status: 'approved' | 'rejected' | 'requires_review';

  @IsString()
  @IsOptional()
  rejectionReason?: string;

  @IsNumber()
  @IsOptional()
  @Min(1000)
  verifiedAmount?: number;

  @IsString()
  @IsOptional()
  notes?: string;

  @IsString()
  @IsNotEmpty()
  method: PaymentMethod;
}

export class GetPaymentReceiptsFilterDto {
  @IsOptional()
  @IsEnum(PaymentVerificationStatus)
  status?: PaymentVerificationStatus;

  @IsOptional()
  @IsEnum(PaymentMethod)
  paymentMethod?: PaymentMethod;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  limit?: number = 10;

  @IsOptional()
  @IsString()
  search?: string;
}
