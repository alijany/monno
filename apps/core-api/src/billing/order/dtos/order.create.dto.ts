import {
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
} from 'class-validator';
import { DiscountCodeEntity } from 'src/discount/entities/discount-code.entity';
import { PaymentMethod } from 'src/billing/payment/enums/payment-method.enum';
import { ProductType } from '../order.entity';

export class CreateOrderData {
  @IsNumber()
  @IsNotEmpty()
  amount: number;

  @IsEnum(PaymentMethod)
  @IsNotEmpty()
  paymentMethod: PaymentMethod;

  @IsEnum(ProductType)
  @IsNotEmpty()
  productType: ProductType;

  @IsString()
  @IsOptional()
  productId?: string;

  @IsOptional()
  productMetadata?: Record<string, any>;

  /**
   * Optional discount code - when set, the order has a discount applied
   */
  @IsOptional()
  discountCode?: DiscountCodeEntity;

  /**
   * Original amount before discount (if discount applied)
   */
  @IsOptional()
  @IsNumber()
  originalAmount?: number;

  /**
   * Discount amount applied (if discount applied)
   */
  @IsOptional()
  @IsNumber()
  discountAmount?: number;

  @IsNumber()
  @IsOptional()
  organizationId?: number;
}
