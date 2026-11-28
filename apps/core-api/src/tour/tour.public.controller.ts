import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import { PublicToursQueryDto } from './dtos/public-tour.dto';
import { TourPublicService } from './tour.public.service';
import { validationPipes } from 'src/libs/error/error.pipe.validation';

/**
 * The B2C face (E7-1): unauthenticated tour browsing for travelers.
 *
 * Intentionally *not* the guarded {@link TourController} with relaxed guards —
 * a separate controller and a whitelist projection keep the admin surface
 * incapable of leaking (docs/engine/e7-public-site.md §2).
 *
 * Not rate limited for now (founder, 2026-11-28): the throttler keys on the
 * request IP, the API does not trust the reverse proxy's client address, and
 * the PWA's server-side reads all arrive from one address — so a per-IP limit
 * here would be one shared limit for every visitor. Reinstate it together
 * with proxy-aware client IPs (docs/engine/e7-public-site.md §2).
 */
@Controller('public/tours')
export class TourPublicController {
  constructor(private readonly tourPublicService: TourPublicService) {}

  @Get()
  list(@Query(...validationPipes) query: PublicToursQueryDto) {
    return this.tourPublicService.list(query);
  }

  /**
   * Declared before `:id` on purpose — `ParseIntPipe` would otherwise reject
   * `/public/tours/sitemap` as a malformed id instead of routing here.
   */
  @Get('sitemap')
  sitemap() {
    return this.tourPublicService.listForSitemap();
  }

  @Get(':id')
  get(@Param('id', ParseIntPipe) id: number) {
    return this.tourPublicService.getOneOrThrow(id);
  }
}
