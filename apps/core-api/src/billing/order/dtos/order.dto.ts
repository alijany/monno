import { Type } from 'class-transformer';
import { IsEnum, IsNumber, IsOptional, Min } from 'class-validator';
import { OrderStatus } from '../order.constants';

export class GetOrdersQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  page?: number = 0;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  limit?: number = 6;

  @IsOptional()
  @IsEnum(OrderStatus)
  status?: OrderStatus;

  @Type(() => Number)
  @IsNumber()
  roleId?: number;
}

export class OrderDto {
  id: number;

  amount: number;

  status: OrderStatus;

  created_at: Date;
}

export class OrdersResponseDto {
  data: OrderDto[];
  meta: {
    page: number;
    limit: number;
    total: number;
    pageCount: number;
  };
}

export class OrderDetailResponseDto extends OrderDto {}
