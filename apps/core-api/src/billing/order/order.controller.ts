import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  UseGuards,
  ValidationPipe,
} from '@nestjs/common';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { RolesGuard } from 'src/auth/guards/roles.guard';
import { UserEntity } from 'src/user/user.entity';
import { OrderService } from './order.service';
import { CreateOrderData } from './dtos/order.create.dto';
import {
  OrderDetailResponseDto,
  OrdersResponseDto,
  GetOrdersQueryDto,
} from './dtos/order.dto';
import { RetryOrderDto } from './dtos/retry-order.dto';
import { OrderReceiptService } from './order.service.receipt';

@Controller('orders')
@UseGuards(JwtAuthGuard, RolesGuard)
export class OrderController {
  constructor(
    private readonly order: OrderService,
    private readonly orderReceiptService: OrderReceiptService,
  ) {}

  @Get()
  async getOrders(
    @Query(new ValidationPipe({ transform: true })) query: GetOrdersQueryDto,
    @CurrentUser() user: UserEntity,
  ): Promise<OrdersResponseDto> {
    return await this.order.findPaginated(query, user.id);
  }

  @Get(':id')
  async getOrderDetail(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: UserEntity,
  ): Promise<OrderDetailResponseDto> {
    const order = await this.order.findOne({
      id,
      customer: user.id,
    });
    return this.order.mapOrderDetail(order);
  }

  @Post()
  async createOrder(
    @Body() createOrderDto: CreateOrderData,
    @CurrentUser() user: UserEntity,
  ) {
    const { order, redirectUrl, clientReferenceNumber } =
      await this.order.createOrder(createOrderDto, user);

    return {
      ...this.order.mapOrderDetail(order),
      redirectUrl,
      clientReferenceNumber,
    };
  }

  @Post(':id/retry')
  async retryOrder(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: RetryOrderDto,
    @CurrentUser() user: UserEntity,
  ) {
    return this.order.retryFailedOrder(id, body.paymentMethod, user);
  }

  @Get(':id/status')
  async getOrderStatus(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: UserEntity,
  ) {
    return this.order.getOrderStatus(id, user.id);
  }

  @Get(':id/receipt')
  async getOrderReceipt(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: UserEntity,
  ) {
    return await this.orderReceiptService.generateReceiptData(id, user.id);
  }
}
