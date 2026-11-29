import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
} from '@nestjs/common';
import { EntityManager } from '@mikro-orm/core';
import type { Response } from 'express';
import { CodedNotFoundException } from 'src/libs/error/error.exception.coded';
import { ProviderEventService } from '../../provider-event.service';
import {
  MockGatewayPurchaseEntity,
  MockPurchaseStatus,
} from './mock-gateway-purchase.entity';
import { MOCK_PROVIDER_KEY } from './mock-gateway.provider';

type Outcome = 'succeed' | 'fail' | 'abandon';

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * The mock gateway's payment page: what a real gateway's hosted page is to
 * the payer. Its buttons change the gateway's own state, then — like a real
 * gateway's webhook — post a provider event, and send the browser back to
 * the return URL the core gave the gateway.
 */
@Controller('payments/mock-gateway')
export class MockGatewayController {
  constructor(
    private readonly em: EntityManager,
    private readonly events: ProviderEventService,
  ) {}

  @Get(':attemptPublicId')
  async page(
    @Param('attemptPublicId', ParseUUIDPipe) attemptPublicId: string,
    @Res() res: Response,
  ) {
    const purchase = await this.find(attemptPublicId);
    const open = purchase.status === MockPurchaseStatus.PENDING;
    const action = escapeHtml(attemptPublicId);
    res.setHeader('Cache-Control', 'no-store');
    res.type('html').send(`<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Mock payment gateway</title>
<style>
  body{font:16px/1.5 system-ui,sans-serif;max-width:28rem;margin:3rem auto;padding:0 1rem;color:#111}
  .card{border:1px solid #ccc;border-radius:12px;padding:1.5rem}
  .amount{font-size:1.75rem;font-weight:700}
  button{font:inherit;padding:.6rem 1rem;border-radius:8px;border:1px solid #888;margin:.25rem .25rem 0 0;cursor:pointer}
  .ok{background:#0a7d34;color:#fff;border-color:#0a7d34}
  small{color:#555}
</style></head>
<body><div class="card">
  <p><strong>Mock payment gateway</strong> — development only, no money moves.</p>
  <p>${escapeHtml(purchase.description)}</p>
  <p class="amount">${purchase.amountMinor} ${escapeHtml(
      purchase.currencyCode,
    )}</p>
  <p><small>Purchase ${escapeHtml(purchase.reference)} · ${
      purchase.status
    }</small></p>
  ${
    open
      ? `<form method="post" action="${action}">
    <label>Verification timeouts before answering
      <select name="timeouts"><option>0</option><option>1</option><option>3</option></select>
    </label><br>
    <button class="ok" name="outcome" value="succeed">Succeed</button>
    <button name="outcome" value="fail">Fail</button>
    <button name="outcome" value="abandon">Abandon</button>
  </form>`
      : `<p><a href="${escapeHtml(
          purchase.returnUrl,
        )}">Return to the shop</a></p>`
  }
</div></body></html>`);
  }

  @Post(':attemptPublicId')
  async complete(
    @Param('attemptPublicId', ParseUUIDPipe) attemptPublicId: string,
    @Body() body: { outcome?: string; timeouts?: string },
    @Res() res: Response,
  ) {
    const outcome = body?.outcome as Outcome;
    if (!['succeed', 'fail', 'abandon'].includes(outcome)) {
      return res.status(400).send('Unknown outcome');
    }
    const em = this.em.fork();
    const purchase = await this.find(attemptPublicId, em);

    if (purchase.status === MockPurchaseStatus.PENDING) {
      purchase.status = {
        succeed: MockPurchaseStatus.SUCCEEDED,
        fail: MockPurchaseStatus.FAILED,
        abandon: MockPurchaseStatus.ABANDONED,
      }[outcome];
      purchase.pendingTimeouts = Math.min(
        Math.max(Number(body.timeouts) || 0, 0),
        5,
      );
      await em.flush();

      // An abandoned purchase sends nothing, as a payer closing the tab
      // would; the reconciler finds it later.
      if (outcome !== 'abandon') {
        await this.events.receive(MOCK_PROVIDER_KEY, {
          headers: {},
          query: {},
          body: {
            purchase: purchase.reference,
            event: outcome === 'succeed' ? 'succeeded' : 'failed',
          },
        });
      }
    }
    return res.redirect(303, purchase.returnUrl);
  }

  private async find(attemptPublicId: string, em = this.em.fork()) {
    const purchase = await em.findOne(MockGatewayPurchaseEntity, {
      attemptPublicId,
    });
    if (!purchase) {
      throw new CodedNotFoundException(
        'payment.mock_purchase_not_found',
        'No mock purchase for this attempt',
      );
    }
    return purchase;
  }
}
