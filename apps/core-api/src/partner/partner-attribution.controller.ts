import { Controller, Get, Query, Req, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import { Public } from 'src/auth/decorators/public.decorator';
import {
  BookingIntroducer,
  PartnerAttributionService,
} from './partner-attribution.service';
import {
  PARTNER_ATTRIBUTION_COOKIE,
  readPartnerAttributionCookie,
} from './partner-attribution.token';

/**
 * Where a storefront's "Book on monno" lands (E10-5). Served on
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

  /**
   * Which partner's storefront sent this traveler to `tourId`, read from the
   * attribution cookie, so the booking page can say where they came from and
   * link back. The PWA server forwards the cookie when it renders that page.
   * Null for anything else, including a malformed id: it never blocks booking.
   */
  @Get('current')
  @Public()
  async current(
    @Query('tourId') tourId: unknown,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ partner: BookingIntroducer | null }> {
    res.setHeader('Cache-Control', 'no-store');
    const id = Number(tourId);
    if (!Number.isSafeInteger(id) || id <= 0) return { partner: null };
    return {
      partner: await this.attributions.introducerFor({
        attributionId: readPartnerAttributionCookie(req),
        tourId: id,
        at: new Date(),
      }),
    };
  }
}
