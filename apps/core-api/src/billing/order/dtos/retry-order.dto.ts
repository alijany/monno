import { IsEnum, IsNotEmpty } from 'class-validator';
import { PaymentMethod } from 'src/billing/payment/enums/payment-method.enum';

export class RetryOrderDto {
  @IsEnum(PaymentMethod)
  @IsNotEmpty()
  paymentMethod: PaymentMethod;
}
