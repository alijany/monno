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
import { FileInterceptor } from '@nestjs/platform-express';
import { Response } from 'express';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { RolesGuard } from 'src/auth/guards/roles.guard';
import { NotificationType } from 'src/notification/notification.constants';
import { NotificationService } from 'src/notification/services/notification.service';
import { OrderService } from 'src/billing/order/order.service';
import { ProductType } from 'src/billing/order/order.entity';
import { SubscriptionLifecycleService } from 'src/subscription/services/subscription-lifecycle.service';
import { SubscriptionService } from 'src/subscription/services/subscription.service';
import { UserEntity } from 'src/user/user.entity';
import { WalletService } from 'src/wallet/wallet.service';
import { Public } from '../../../auth/decorators/public.decorator';
import { OrderStatus } from '../../order/order.constanst';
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
    private readonly subscriptionService: SubscriptionService,
    private readonly subscriptionLifecycleService: SubscriptionLifecycleService,
    private readonly walletService: WalletService,
    private readonly notificationService: NotificationService,
  ) {}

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
    // @CurrentUser() user: UserEntity,
  ) {
    if (!file) {
      throw new BadRequestException('Receipt file is required');
    }

    // Determine payment method from the request (you might want to add this to the DTO)
    const method = PaymentMethod.CARD_TO_CARD; // Default, or get from DTO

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

      // Build filter conditions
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

      // Update transaction status based on verification result
      if (dto.status === 'approved') {
        // Find and update the related transaction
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

          // Update order status
          if (transaction.order) {
            await this.orderService.updateOne(transaction.order.id, {
              status: OrderStatus.SUCCESSFUL,
            });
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

  // Legacy Jibit callback - maintain backward compatibility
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

      // Find the transaction by clientReferenceNumber
      const transaction = await this.transactionService.findOne(transactionId, {
        populate: ['order'] as never,
      });

      if (!transaction) {
        this.logger.error(
          `Transaction not found for clientReferenceNumber: ${query.clientReferenceNumber} and Jibit orderId: ${query.orderId}`,
        );
        redirectUrl = `${frontendCallbackBaseUrl}/${query.clientReferenceNumber}?status=error&code=TXN_NOT_FOUND`;
        res.redirect(redirectUrl);
        responseSent = true;
        return;
      }

      // Prevent reprocessing if already completed or failed
      if (
        transaction.status === TransactionStatus.SUCCESSFUL ||
        transaction.status === TransactionStatus.FAILED
      ) {
        this.logger.warn(
          `Transaction ${transaction.id} already processed with status: ${transaction.status}. Jibit status: ${query.status}`,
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
            `Jibit verification successful for Jibit orderId: ${query.orderId}, clientRef: ${verificationResult.clientReferenceNumber}`,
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

            // Fetch order with all relations
            const order = await this.orderService.findOne(
              { id: transaction.order.id },
              {
                populate: ['customer'] as never,
              },
            );

            // Activate subscription if order has a subscription plan relation
            if (
              order?.productType === ProductType.SUBSCRIPTION &&
              order?.customer
            ) {
              const planId = order.productMetadata?.planId;
              const planTier = order.productMetadata?.tier;

              if (planId && planTier) {
                this.logger.log(
                  `Activating subscription plan ${planTier} for user ${order.customer.id}`,
                );

                // Find plan entity
                const plan = await this.subscriptionService.getPlanByTier(
                  planTier,
                );

                if (plan) {
                  await this.subscriptionLifecycleService.createSubscription(
                    order.customer,
                    plan,
                    { orderId: order.id },
                  );
                }
              }
            }

            // Complete wallet deposit if order has a wallet transaction relation
            if (
              order?.productType === ProductType.WALLET_TOPUP &&
              order.productMetadata?.walletTransactionId
            ) {
              const walletTransactionId =
                order.productMetadata.walletTransactionId;
              this.logger.log(
                `Completing wallet deposit for wallet transaction ${walletTransactionId}`,
              );
              await this.walletService.completePendingDeposit(
                walletTransactionId,
              );

              // Notify user about successful wallet top-up logic here (copying the same logic)
              try {
                const wallet = await this.walletService.getWallet(
                  order.customer.id,
                );
                await this.notificationService.sendToUser(
                  order.customer.id,
                  `کیف پول شما با موفقیت شارژ شد (+${order.amount})`,
                  {
                    metadata: {
                      category: 'wallet',
                      event: 'wallet_topup_success',
                      orderId: order.id,
                      walletTransactionId: walletTransactionId,
                      newBalance: wallet.balance,
                    },
                    preferredChannels: [NotificationType.SYSTEM],
                  },
                );
              } catch (e) {
                this.logger.warn(
                  `Failed to send wallet top-up notification: ${e?.message}`,
                );
              }
            }
          }

          redirectUrl = `${frontendCallbackBaseUrl}/${transaction.id}?status=success`;
          if (transaction.order) {
            redirectUrl += `&orderId=${transaction.order.id}`;
          }
        } else {
          this.logger.warn(
            `Jibit verification failed or unverifiable for Jibit orderId: ${query.orderId}. Status: ${verificationResult.status}`,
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

            // Fail wallet transaction if order has a wallet transaction relation
            const order = await this.orderService.findOne({
              id: transaction.order.id,
            });

            if (
              order?.productType === ProductType.WALLET_TOPUP &&
              order.productMetadata?.walletTransactionId
            ) {
              await this.walletService.failPendingDeposit(
                order.productMetadata.walletTransactionId,
              );

              // Notify user about failed wallet top-up (if user context known)
              try {
                const fullOrder = await this.orderService.findOne(
                  { id: order.id },
                  { populate: ['customer'] as never },
                );
                if (fullOrder?.customer) {
                  await this.notificationService.sendToUser(
                    fullOrder.customer.id,
                    `پرداخت برای شارژ کیف پول ناموفق بود`,
                    {
                      metadata: {
                        category: 'wallet',
                        event: 'wallet_topup_failed',
                        orderId: order.id,
                      },
                      preferredChannels: [NotificationType.SYSTEM],
                    },
                  );
                }
              } catch (e) {
                this.logger.warn(
                  `Failed to send wallet top-up failure notification: ${
                    e?.message || e
                  }`,
                );
              }
            }
          }

          redirectUrl = `${frontendCallbackBaseUrl}/${transaction.id}?status=failure&reason=verification_failed`;
          if (transaction.order) {
            redirectUrl += `&orderId=${transaction.order.id}`;
          }
        }
      } else {
        this.logger.warn(
          `Payment failed or was cancelled on Jibit side for Jibit orderId: ${query.orderId}. Status: ${query.status}`,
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

          // Fail wallet transaction if order has a wallet transaction relation
          const order = await this.orderService.findOne({
            id: transaction.order.id,
          });
          if (
            order?.productType === ProductType.WALLET_TOPUP &&
            order.productMetadata?.walletTransactionId
          ) {
            await this.walletService.failPendingDeposit(
              order.productMetadata.walletTransactionId,
            );
          }
        }

        redirectUrl = `${frontendCallbackBaseUrl}/${transaction.id}?status=failure&reason=gateway_declined`;
        if (transaction.order) {
          redirectUrl += `&orderId=${transaction.order.id}`;
        }
      }
    } catch (error) {
      this.logger.error(
        `Error processing Jibit callback for Jibit orderId: ${query.orderId}, clientRef: ${query.clientReferenceNumber}:`,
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

  // Zibal callback handler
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

      // Zibal sends orderId as our clientReferenceNumber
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

      // Find the transaction by our clientReferenceNumber (orderId in Zibal terms)
      const transaction = await this.transactionService.findOne(transactionId, {
        populate: ['order'] as never,
      });

      if (!transaction) {
        this.logger.error(
          `Transaction not found for orderId: ${query.orderId}, Zibal trackId: ${query.trackId}`,
        );
        redirectUrl = `${frontendCallbackBaseUrl}/${query.orderId}?status=error&code=TXN_NOT_FOUND`;
        res.redirect(redirectUrl);
        responseSent = true;
        return;
      }

      // Prevent reprocessing if already completed or failed
      if (
        transaction.status === TransactionStatus.SUCCESSFUL ||
        transaction.status === TransactionStatus.FAILED
      ) {
        this.logger.warn(
          `Transaction ${transaction.id} already processed with status: ${transaction.status}. Zibal success: ${query.success}`,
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
        // Verify the payment with Zibal
        const verificationResult =
          await this.paymentService.verifyGatewayPayment(
            PaymentMethod.ZIBAL,
            query.trackId,
          );

        if (verificationResult.status === 'SUCCESSFUL') {
          this.logger.log(
            `Zibal verification successful for trackId: ${query.trackId}, clientRef: ${query.orderId}`,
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

            // Fetch order with all relations
            const order = await this.orderService.findOne(
              { id: transaction.order.id },
              {
                populate: ['customer'] as never,
              },
            );

            // Activate subscription if order has a subscription plan relation
            if (
              order?.productType === ProductType.SUBSCRIPTION &&
              order?.customer
            ) {
              const planId = order.productMetadata?.planId;
              const planTier = order.productMetadata?.tier;

              if (planId && planTier) {
                this.logger.log(
                  `Activating subscription plan ${planTier} for user ${order.customer.id}`,
                );

                // Find plan entity
                const plan = await this.subscriptionService.getPlanByTier(
                  planTier,
                );

                if (plan) {
                  await this.subscriptionLifecycleService.createSubscription(
                    order.customer,
                    plan,
                    { orderId: order.id },
                  );
                }
              }
            }

            // Complete wallet deposit if order has a wallet transaction relation
            if (
              order?.productType === ProductType.WALLET_TOPUP &&
              order.productMetadata?.walletTransactionId
            ) {
              const walletTransactionId =
                order.productMetadata.walletTransactionId;

              this.logger.log(
                `Completing wallet deposit for wallet transaction ${walletTransactionId}`,
              );
              await this.walletService.completePendingDeposit(
                walletTransactionId,
              );

              // Notify user about successful wallet top-up logic here (copying the same logic)
              try {
                const wallet = await this.walletService.getWallet(
                  order.customer.id,
                );
                await this.notificationService.sendToUser(
                  order.customer.id,
                  `کیف پول شما با موفقیت شارژ شد (+${order.amount})`,
                  {
                    metadata: {
                      category: 'wallet',
                      event: 'wallet_topup_success',
                      orderId: order.id,
                      walletTransactionId: walletTransactionId,
                      newBalance: wallet.balance,
                    },
                    preferredChannels: [NotificationType.SYSTEM],
                  },
                );
              } catch (e) {
                this.logger.warn(
                  `Failed to send wallet top-up notification: ${e?.message}`,
                );
              }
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

            // Fail wallet transaction if order has a wallet transaction relation
            const order = await this.orderService.findOne({
              id: transaction.order.id,
            });

            if (
              order?.productType === ProductType.WALLET_TOPUP &&
              order.productMetadata?.walletTransactionId
            ) {
              await this.walletService.failPendingDeposit(
                order.productMetadata.walletTransactionId,
              );

              // Notify user about failed wallet top-up (if user context known)
              try {
                const fullOrder = await this.orderService.findOne(
                  { id: order.id },
                  { populate: ['customer'] as never },
                );
                if (fullOrder?.customer) {
                  await this.notificationService.sendToUser(
                    fullOrder.customer.id,
                    `پرداخت برای شارژ کیف پول ناموفق بود`,
                    {
                      metadata: {
                        category: 'wallet',
                        event: 'wallet_topup_failed',
                        orderId: order.id,
                      },
                      preferredChannels: [NotificationType.SYSTEM],
                    },
                  );
                }
              } catch (e) {
                this.logger.warn(
                  `Failed to send wallet top-up failure notification: ${
                    e?.message || e
                  }`,
                );
              }
            }
          }

          redirectUrl = `${frontendCallbackBaseUrl}/${transaction.id}?status=failure&reason=verification_failed`;
          if (transaction.order) {
            redirectUrl += `&orderId=${transaction.order.id}`;
          }
        }
      } else {
        this.logger.warn(
          `Payment failed or was cancelled on Zibal side for trackId: ${query.trackId}. Success: ${query.success}, Status: ${query.status}`,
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

          // Fail wallet transaction if order has a wallet transaction relation
          const order = await this.orderService.findOne({
            id: transaction.order.id,
          });
          if (
            order?.productType === ProductType.WALLET_TOPUP &&
            order.productMetadata?.walletTransactionId
          ) {
            await this.walletService.failPendingDeposit(
              order.productMetadata.walletTransactionId,
            );
          }
        }

        redirectUrl = `${frontendCallbackBaseUrl}/${transaction.id}?status=failure&reason=gateway_declined`;
        if (transaction.order) {
          redirectUrl += `&orderId=${transaction.order.id}`;
        }
      }
    } catch (error) {
      this.logger.error(
        `Error processing Zibal callback for trackId: ${query.trackId}, orderId: ${query.orderId}:`,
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
