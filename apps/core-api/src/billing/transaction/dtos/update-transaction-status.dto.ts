import { IsEnum, IsOptional, IsString } from 'class-validator';
import { TransactionStatus } from '../transaction.constants';

export class UpdateTransactionStatusDto {
  @IsEnum(TransactionStatus)
  status: TransactionStatus;

  @IsOptional()
  @IsString()
  gatewayTransactionId?: string;

  @IsOptional()
  @IsString()
  gatewayRefId?: string;

  @IsOptional()
  @IsString()
  responseCode?: string;

  @IsOptional()
  @IsString()
  responseMessage?: string;

  @IsOptional()
  metaData?: Record<string, any>;
}
