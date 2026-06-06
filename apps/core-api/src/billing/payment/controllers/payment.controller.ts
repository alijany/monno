import { FilterQuery } from '@mikro-orm/core';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Logger,
  Param,
  ParseEnumPipe,
  Patch,
  Post,
  Query,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { FileInterceptor } from '@nestjs/platform-express';
import { Response } from 'express';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { RolesGuard } from 'src/auth/guards/roles.guard';
import { OrderService } from 'src/billing/order/order.service';
import { UserEntity } from 'src/user/user.entity';
import { Public } from '../../../auth/decorators/public.decorator';
import { OrderStatus } from '../../order/order.constants';
import { Role } from '../../../roles/roles.constants';
import { TransactionStatus } from '../../transaction/transaction.constants';
import { TransactionService } from '../../transaction/transaction.service';
import { JibitCallbackParams } from '../dtos/jibit.dto';
import { ZibalCallbackParams, ZibalPaymentStatus } from '../dtos/zibal.dto';
import {
  GetPaymentReceiptsFilterDto,
  SubmitPaymentReceiptDto,
  VerifyPaymentReceiptDto,
} from '../dtos/payment.dto';
import { PaymentReceipt } from '../entities/payment-receipt.entity';
import { PaymentMethod } from '../enums/payment-method.enum';
import { PaymentService } from '../services/payment.service';
import { PaymentReceiptService } from '../services/payment.service.receipt';
import {
  BillingEventTypes,
  PaymentFailedEvent,
  PaymentSuccessfulEvent,
} from '../../billing.events';
import { OrderEntity } from '../../order/order.entity';
import { TransactionEntity } from '../../transaction/transaction.entity';

@Controller('payment')
@UseGuards(JwtAuthGuard, RolesGuard)
export class PaymentController {
  private readonly logger = new Logger(PaymentController.name);

  constructor(
    private readonly paymentService: PaymentService,
    private readonly transactionService: TransactionService,
    private readonly orderService: OrderService,
    private readonly configService: ConfigService,
    private readonly paymentReceiptService: PaymentReceiptService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  private async _handlePaymentSuccess(
    order: OrderEntity,
    transaction: TransactionEntity,
  ): Promise<void> {
    await this.eventEmitter.emitAsync(BillingEventTypes.PAYMENT_SUCCESSFUL, {
      orderId: order.id,
      transactionId: transaction.id,
      customerId: order.customer.id,
      amount: Number(order.amount),
      productType: order.productType,
      productMetadata: order.productMetadata,
    } as PaymentSuccessfulEvent);
  }

  private async _handlePaymentFailed(
    order: OrderEntity,
    transaction: TransactionEntity,
  ): Promise<void> {
    await this.eventEmitter.emitAsync(BillingEventTypes.PAYMENT_FAILED, {
      orderId: order.id,
      transactionId: transaction.id,
      customerId: order.customer?.id,
      productType: order.productType,
    } as PaymentFailedEvent);
  }

  @Get('methods')
  @Public()
  async getAvailablePaymentMethods() {
    const methods = await this.paymentService.getAvailablePaymentMethods();
    return {
      success: true,
      data: methods,
    };
  }

  @Get('instructions/:method')
  async getPaymentInstructions(
    @Param('method', new ParseEnumPipe(PaymentMethod)) method: PaymentMethod,
  ) {
    const instructions = await this.paymentService.getPaymentInstructions(
      method,
    );
    return {
      success: true,
      data: instructions,
    };
  }

  @Post('receipt/submit')
  @UseInterceptors(
    FileInterceptor('receiptFile', {
      limits: {
        fileSize: 5 * 1024 * 1024, // 5MB
      },
      fileFilter: (req, file, callback) => {
        const allowedTypes = [
          'image/jpeg',
          'image/png',
          'image/jpg',
          'application/pdf',
        ];
        if (allowedTypes.includes(file.mimetype)) {
          callback(null, true);
        } else {
          callback(
            new BadRequestException(
              'Only JPEG, PNG, JPG, and PDF files are allowed',
            ),
            false,
          );
        }
      },
    }),
  )
  async submitPaymentReceipt(
    @Body() dto: SubmitPaymentReceiptDto,
    @UploadedFile() file: Express.Multer.File,
  ) {
    if (!file) {
      throw new BadRequestException('Receipt file is required');
    }

    const method = PaymentMethod.CARD_TO_CARD;

    try {
      const result = await this.paymentService.submitManualPaymentReceipt(
        method,
        {
          clientReferenceNumber: dto.clientReferenceNumber,
          amount: dto.amount,
          receiptFile: file.buffer,
          fileName: file.originalname,
          fileType: file.mimetype,
          description: dto.description,
          paymentDate: dto.paymentDate ? new Date(dto.paymentDate) : undefined,
          referenceNumber: dto.referenceNumber,
        },
      );

      return {
        success: true,
        data: result,
      };
    } catch (error) {
      this.logger.error(`Failed to submit payment receipt:`, error);
      throw new BadRequestException(error.message);
    }
  }

  @Get('admin/receipts')
  @Roles(Role.ADMIN)
  async getPaymentReceipts(@Query() filters: GetPaymentReceiptsFilterDto) {
    try {
      const { page = 1, limit = 10, status, paymentMethod, search } = filters;

      const where: FilterQuery<PaymentReceipt> = {};
      if (status) {
        where.status = status;
      }
      if (paymentMethod) {
        where.paymentMethod = paymentMethod;
      }
      if (search) {
        where.$or = [
          { clientReferenceNumber: { $like: `%${search}%` } },
          { referenceNumber: { $like: `%${search}%` } },
          { description: { $like: `%${search}%` } },
        ];
      }

      const [receipts, total] = await this.paymentReceiptService.findAll(
        where,
        {
          orderBy: { created_at: 'DESC' },
          limit,
          offset: (page - 1) * limit,
        },
      );

      const pageCount = Math.ceil(total / limit);

      return {
        items: receipts,
        meta: {
          total,
          page,
          limit,
          pageCount,
        },
      };
    } catch (error) {
      this.logger.error(`Failed to fetch payment receipts:`, error);
      throw new BadRequestException(error.message);
    }
  }

  @Patch('receipt/verify')
  @Roles(Role.ADMIN)
  async verifyPaymentReceipt(
    @Body() dto: VerifyPaymentReceiptDto,
    @CurrentUser() user: UserEntity,
  ) {
    try {
      const result = await this.paymentService.verifyManualPaymentReceipt(
        dto.method,
        dto.receiptId,
        {
          status: dto.status as any,
          verifiedBy: user.id,
          rejectionReason: dto.rejectionReason,
          verifiedAmount: dto.verifiedAmount,
          notes: dto.notes,
        },
      );

      if (dto.status === 'approved') {
        const transaction = await this.transactionService.findOne(
          dto.clientReferenceId,
          {
            populate: ['order'] as never,
          },
        );
        if (transaction) {
          await this.transactionService.updateTransactionStatus(
            transaction.id,
            TransactionStatus.SUCCESSFUL,
            {
              responseCode: 'APPROVED',
              responseMessage: 'Manual payment verification approved',
              gatewayRefId: dto.receiptId.toString(),
              metaData: {
                ...transaction.metaData,
                manualVerification: result,
              },
            },
          );

          if (transaction.order) {
            await this.orderService.updateOne(transaction.order.id, {
              status: OrderStatus.SUCCESSFUL,
            });

            const order = await this.orderService.findOne(
              { id: transaction.order.id },
              { populate: ['customer'] as never },
            );
            if (order?.customer) {
              await this._handlePaymentSuccess(order, transaction);
            }
          }
        }
      }

      return {
        success: true,
        data: result,
      };
    } catch (error) {
      this.logger.error(`Failed to verify payment receipt:`, error);
      throw new BadRequestException(error.message);
    }
  }

  @Public()
  @Get('jibit-callback')
  async handleJibitCallback(
    @Query() query: JibitCallbackParams,
    @Res() res: Response,
  ): Promise<void> {
    const frontendCallbackBaseUrl = this.configService.get<string>(
      'JIBIT_FRONTEND_CALLBACK_URL',
    );
    let redirectUrl = `${frontendCallbackBaseUrl}?status=error&code=UNKNOWN_ERROR`;
    let responseSent = false;

    try {
      this.logger.log(`Jibit callback received: ${JSON.stringify(query)}`);

      const transactionId = Number(query.clientReferenceNumber);
      if (!isFinite(transactionId)) {
        this.logger.error(
          `Invalid clientReferenceNumber: ${query.clientReferenceNumber}`,
        );
        redirectUrl = `${frontendCallbackBaseUrl}?status=error&code=INVALID_CLIENT_REF`;
        res.redirect(redirectUrl);
        responseSent = true;
        return;
      }

      const transaction = await this.transactionService.findOne(transactionId, {
        populate: ['order'] as never,
      });

      if (!transaction) {
        this.logger.error(
          `Transaction not found for clientReferenceNumber: ${query.clientReferenceNumber}`,
        );
        redirectUrl = `${frontendCallbackBaseUrl}/${query.clientReferenceNumber}?status=error&code=TXN_NOT_FOUND`;
        res.redirect(redirectUrl);
        responseSent = true;
        return;
      }

      if (
        transaction.status === TransactionStatus.SUCCESSFUL ||
        transaction.status === TransactionStatus.FAILED
      ) {
        this.logger.warn(
          `Transaction ${transaction.id} already processed with status: ${transaction.status}`,
        );
        redirectUrl = `${frontendCallbackBaseUrl}/${transaction.id}?status=${
          transaction.status === TransactionStatus.SUCCESSFUL
            ? 'success'
            : 'failure'
        }`;
        if (transaction.order) {
          redirectUrl += `&orderId=${transaction.order.id}`;
        }
        res.redirect(redirectUrl);
        responseSent = true;
        return;
      }

      if (query.status === 'SUCCESSFUL' && query.refNum) {
        const verificationResult =
          await this.paymentService.verifyGatewayPayment(
            query.environment === 'sandbox'
              ? PaymentMethod.MOCK
              : PaymentMethod.JIBIT,
            query.orderId,
          );

        if (verificationResult.status === 'SUCCESSFUL') {
          this.logger.log(
            `Jibit verification successful for orderId: ${query.orderId}`,
          );

          await this.transactionService.updateTransactionStatus(
            transaction.id,
            TransactionStatus.SUCCESSFUL,
            {
              gatewayRefId: verificationResult.refNum || query.refNum,
              responseCode: verificationResult.status,
              responseMessage: 'Payment successful',
              metaData: {
                ...transaction.metaData,
                jibitVerification: verificationResult,
              },
            },
          );

          if (transaction.order) {
            await this.orderService.updateOne(transaction.order.id, {
              status: OrderStatus.SUCCESSFUL,
            });

            const order = await this.orderService.findOne(
              { id: transaction.order.id },
              { populate: ['customer'] as never },
            );

            if (order?.customer) {
              await this._handlePaymentSuccess(order, transaction);
            }
          }

          redirectUrl = `${frontendCallbackBaseUrl}/${transaction.id}?status=success`;
          if (transaction.order) {
            redirectUrl += `&orderId=${transaction.order.id}`;
          }
        } else {
          this.logger.warn(
            `Jibit verification failed for orderId: ${query.orderId}. Status: ${verificationResult.status}`,
          );

          await this.transactionService.updateTransactionStatus(
            transaction.id,
            TransactionStatus.FAILED,
            {
              responseCode: verificationResult.status,
              responseMessage: `Payment verification failed: ${verificationResult.status}`,
              gatewayRefId: query.refNum,
              metaData: {
                ...transaction.metaData,
                jibitVerification: verificationResult,
              },
            },
          );

          if (transaction.order) {
            await this.orderService.updateOne(transaction.order.id, {
              status: OrderStatus.FAILED,
            });

            const order = await this.orderService.findOne(
              { id: transaction.order.id },
              { populate: ['customer'] as never },
            );
            if (order) {
              await this._handlePaymentFailed(order, transaction);
            }
          }

          redirectUrl = `${frontendCallbackBaseUrl}/${transaction.id}?status=failure&reason=verification_failed`;
          if (transaction.order) {
            redirectUrl += `&orderId=${transaction.order.id}`;
          }
        }
      } else {
        this.logger.warn(
          `Payment failed or was cancelled on Jibit side. Status: ${query.status}`,
        );

        await this.transactionService.updateTransactionStatus(
          transaction.id,
          TransactionStatus.FAILED,
          {
            responseCode: query.status,
            responseMessage: 'Payment failed or cancelled at gateway',
            gatewayRefId: query.refNum,
            metaData: {
              ...transaction.metaData,
              jibitCallbackStatus: query.status,
            },
          },
        );

        if (transaction.order) {
          await this.orderService.updateOne(transaction.order.id, {
            status: OrderStatus.FAILED,
          });

          const order = await this.orderService.findOne({
            id: transaction.order.id,
          });
          if (order) {
            await this._handlePaymentFailed(order, transaction);
          }
        }

        redirectUrl = `${frontendCallbackBaseUrl}/${transaction.id}?status=failure&reason=gateway_declined`;
        if (transaction.order) {
          redirectUrl += `&orderId=${transaction.order.id}`;
        }
      }
    } catch (error) {
      this.logger.error(
        `Error processing Jibit callback for clientRef: ${query.clientReferenceNumber}:`,
        error,
      );
      redirectUrl = `${frontendCallbackBaseUrl}?status=error&code=PROCESSING_ERROR`;
    } finally {
      if (!responseSent) {
        this.logger.log(`Redirecting to: ${redirectUrl}`);
        res.redirect(redirectUrl);
      }
    }
  }

  @Public()
  @Get('zibal-callback')
  async handleZibalCallback(
    @Query() query: ZibalCallbackParams,
    @Res() res: Response,
  ): Promise<void> {
    const frontendCallbackBaseUrl = this.configService.get<string>(
      'ZIBAL_FRONTEND_CALLBACK_URL',
    );
    let redirectUrl = `${frontendCallbackBaseUrl}?status=error&code=UNKNOWN_ERROR`;
    let responseSent = false;

    try {
      this.logger.log(`Zibal callback received: ${JSON.stringify(query)}`);

      const transactionId = Number(query.orderId);
      if (!isFinite(transactionId)) {
        this.logger.error(
          `Invalid orderId (clientReferenceNumber): ${query.orderId}`,
        );
        redirectUrl = `${frontendCallbackBaseUrl}?status=error&code=INVALID_CLIENT_REF`;
        res.redirect(redirectUrl);
        responseSent = true;
        return;
      }

      const transaction = await this.transactionService.findOne(transactionId, {
        populate: ['order'] as never,
      });

      if (!transaction) {
        this.logger.error(
          `Transaction not found for orderId: ${query.orderId}`,
        );
        redirectUrl = `${frontendCallbackBaseUrl}/${query.orderId}?status=error&code=TXN_NOT_FOUND`;
        res.redirect(redirectUrl);
        responseSent = true;
        return;
      }

      if (
        transaction.status === TransactionStatus.SUCCESSFUL ||
        transaction.status === TransactionStatus.FAILED
      ) {
        this.logger.warn(
          `Transaction ${transaction.id} already processed with status: ${transaction.status}`,
        );
        redirectUrl = `${frontendCallbackBaseUrl}/${transaction.id}?status=${
          transaction.status === TransactionStatus.SUCCESSFUL
            ? 'success'
            : 'failure'
        }`;
        if (transaction.order) {
          redirectUrl += `&orderId=${transaction.order.id}`;
        }
        res.redirect(redirectUrl);
        responseSent = true;
        return;
      }

      const isSuccess = query.success === '1';
      const status = parseInt(query.status, 10);

      if (
        isSuccess &&
        (status === ZibalPaymentStatus.PAID_VERIFIED ||
          status === ZibalPaymentStatus.PAID_NOT_VERIFIED)
      ) {
        const verificationResult =
          await this.paymentService.verifyGatewayPayment(
            PaymentMethod.ZIBAL,
            query.trackId,
          );

        if (verificationResult.status === 'SUCCESSFUL') {
          this.logger.log(
            `Zibal verification successful for trackId: ${query.trackId}`,
          );

          await this.transactionService.updateTransactionStatus(
            transaction.id,
            TransactionStatus.SUCCESSFUL,
            {
              gatewayRefId: verificationResult.refNum || query.trackId,
              responseCode: verificationResult.status,
              responseMessage: 'Payment successful',
              metaData: {
                ...transaction.metaData,
                zibalVerification: verificationResult,
              },
            },
          );

          if (transaction.order) {
            await this.orderService.updateOne(transaction.order.id, {
              status: OrderStatus.SUCCESSFUL,
            });

            const order = await this.orderService.findOne(
              { id: transaction.order.id },
              { populate: ['customer'] as never },
            );

            if (order?.customer) {
              await this._handlePaymentSuccess(order, transaction);
            }
          }

          redirectUrl = `${frontendCallbackBaseUrl}/${transaction.id}?status=success`;
          if (transaction.order) {
            redirectUrl += `&orderId=${transaction.order.id}`;
          }
        } else {
          this.logger.warn(
            `Zibal verification failed for trackId: ${query.trackId}. Status: ${verificationResult.status}`,
          );

          await this.transactionService.updateTransactionStatus(
            transaction.id,
            TransactionStatus.FAILED,
            {
              responseCode: verificationResult.status,
              responseMessage: `Payment verification failed: ${verificationResult.status}`,
              gatewayRefId: query.trackId,
              metaData: {
                ...transaction.metaData,
                zibalVerification: verificationResult,
              },
            },
          );

          if (transaction.order) {
            await this.orderService.updateOne(transaction.order.id, {
              status: OrderStatus.FAILED,
            });

            const order = await this.orderService.findOne({
              id: transaction.order.id,
            });
            if (order) {
              await this._handlePaymentFailed(order, transaction);
            }
          }

          redirectUrl = `${frontendCallbackBaseUrl}/${transaction.id}?status=failure&reason=verification_failed`;
          if (transaction.order) {
            redirectUrl += `&orderId=${transaction.order.id}`;
          }
        }
      } else {
        this.logger.warn(
          `Payment failed or was cancelled on Zibal side. Success: ${query.success}, Status: ${query.status}`,
        );

        await this.transactionService.updateTransactionStatus(
          transaction.id,
          TransactionStatus.FAILED,
          {
            responseCode: query.status,
            responseMessage: 'Payment failed or cancelled at gateway',
            gatewayRefId: query.trackId,
            metaData: {
              ...transaction.metaData,
              zibalCallbackStatus: query.status,
              zibalCallbackSuccess: query.success,
            },
          },
        );

        if (transaction.order) {
          await this.orderService.updateOne(transaction.order.id, {
            status: OrderStatus.FAILED,
          });

          const order = await this.orderService.findOne({
            id: transaction.order.id,
          });
          if (order) {
            await this._handlePaymentFailed(order, transaction);
          }
        }

        redirectUrl = `${frontendCallbackBaseUrl}/${transaction.id}?status=failure&reason=gateway_declined`;
        if (transaction.order) {
          redirectUrl += `&orderId=${transaction.order.id}`;
        }
      }
    } catch (error) {
      this.logger.error(
        `Error processing Zibal callback for trackId: ${query.trackId}:`,
        error,
      );
      redirectUrl = `${frontendCallbackBaseUrl}?status=error&code=PROCESSING_ERROR`;
    } finally {
      if (!responseSent) {
        this.logger.log(`Redirecting to: ${redirectUrl}`);
        res.redirect(redirectUrl);
      }
    }
  }
}
