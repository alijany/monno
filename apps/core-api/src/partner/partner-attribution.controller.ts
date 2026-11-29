import { Controller, Get, Query, Req, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import { Public } from 'src/auth/decorators/public.decorator';
import { PartnerAttributionService } from './partner-attribution.service';
import {
  PARTNER_ATTRIBUTION_COOKIE,
  readPartnerAttributionCookie,
} from './partner-attribution.token';

/**
 * Where a storefront's "View and book on Veravoy" lands (E10-5). Served on
 * the main host, so the cookie it sets is first-party there.
 *
 * Not rate limited, like the public reads since `ea23c9f`: the throttler keys
 * on the proxy's address, so a limit would be one shared bucket that turns
 * travelers away. A row needs a valid signed token, which bounds abuse.
 */
@Controller('public/partner-attribution')
export class PartnerAttributionController {
  constructor(
    private readonly attributions: PartnerAttributionService,
    private readonly configService: ConfigService,
  ) {}

  @Get('claim')
  @Public()
  async claim(
    @Query('t') token: unknown,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const outcome = await this.attributions.claim(
      token,
      readPartnerAttributionCookie(req),
    );

    if (outcome.attribution) {
      res.cookie(PARTNER_ATTRIBUTION_COOKIE, outcome.attribution.key, {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        secure: this.configService.get('NODE_ENV') === 'production',
        maxAge: outcome.attribution.maxAgeMs,
      });
    }
    // A response that sets a per-visitor cookie must never be shared by a cache.
    res.setHeader('Cache-Control', 'no-store');

    // Relative on purpose: the claim is served on the main host, so the
    // traveler stays on the host whose cookie was just set, and nothing in the
    // request or the configuration can point the redirect elsewhere.
    return res.redirect(302, outcome.path);
  }
}
