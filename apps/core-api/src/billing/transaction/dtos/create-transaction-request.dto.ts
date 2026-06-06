import { Type } from 'class-transformer';
import {
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { TransactionType } from '../transaction.constants';

class GatewayDataDto {
  @IsOptional()
  @IsString()
  gatewayName?: string;

  @IsOptional()
  @IsString()
  gatewayTransactionId?: string;

  @IsOptional()
  @IsString()
  gatewayRefId?: string;

  @IsOptional()
  metaData?: Record<string, any>;
}

export class CreateTransactionRequestDto {
  @IsNumber()
  userId: number;

  @IsOptional()
  @IsNumber()
  orderId?: number;

  @IsNumber()
  amount: number;

  @IsEnum(TransactionType)
  type: TransactionType;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  cardNumber?: string;

  @IsOptional()
  @IsString()
  cardHolderName?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => GatewayDataDto)
  gatewayData?: GatewayDataDto;
}
