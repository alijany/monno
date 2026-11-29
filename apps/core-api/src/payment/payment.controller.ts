import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { RolesGuard } from 'src/auth/guards/roles.guard';
import { Role } from 'src/roles/roles.constants';
import { UserEntity } from 'src/user/user.entity';
import {
  InitiatePaymentDto,
  PaymentAttemptView,
  initiationPipes,
} from './dtos/payment-attempt.dto';
import { PaymentAttemptService } from './payment-attempt.service';
import { PaymentConfig } from './payment.config';
import { PaymentReviewService } from './payment-review.service';
import { ProviderEventService } from './provider-event.service';

/** The payer's routes: start an attempt, read its canonical state. */
@Controller()
@UseGuards(JwtAuthGuard)
export class PaymentAttemptController {
  constructor(private readonly attempts: PaymentAttemptService) {}

  @Post('payables/:publicId/payment-attempts')
  @HttpCode(200)
  initiate(
    @CurrentUser() user: UserEntity,
    @Param('publicId') payablePublicId: string,
    @Body(...initiationPipes) dto: InitiatePaymentDto,
  ): Promise<PaymentAttemptView> {
    return this.attempts.initiate(user, payablePublicId, dto);
  }

  @Get('payment-attempts/:publicId')
  get(
    @CurrentUser() user: UserEntity,
    @Param('publicId') publicId: string,
  ): Promise<PaymentAttemptView> {
    return this.attempts.get(user, publicId);
  }
}

/**
 * The two unauthenticated routes. Neither grants any authority: the event
 * endpoint only persists and acknowledges, and the return route is
 * presentation only — it never marks anything paid.
 */
@Controller()
export class PaymentPublicController {
  constructor(
    private readonly events: ProviderEventService,
    private readonly config: PaymentConfig,
  ) {}

  @Post('payment-provider-events/:provider')
  @HttpCode(200)
  async receive(@Param('provider') provider: string, @Req() req: Request) {
    await this.events.receive(provider, {
      headers: req.headers,
      query: req.query as Record<string, unknown>,
      body: req.body,
    });
    return { received: true };
  }

  /**
   * Where a provider sends the payer's browser back. Redirects to the PWA's
   * attempt page by the attempt's public id; any query parameters the
   * provider appended are ignored, never trusted as a result.
   */
  @Get('payments/return/:attemptPublicId')
  return(
    @Param('attemptPublicId') attemptPublicId: string,
    @Res() res: Response,
  ) {
    const id = /^[0-9a-f-]{36}$/i.test(attemptPublicId) ? attemptPublicId : '';
    res.setHeader('Cache-Control', 'no-store');
    return res.redirect(302, this.config.attemptPageUrl(id));
  }
}

/** Read-only operator queue: everything durably flagged for a person. */
@Controller('admin/payments')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class PaymentAdminController {
  constructor(private readonly review: PaymentReviewService) {}

  @Get('needs-review')
  needsReview() {
    return this.review.needsReview();
  }
}
