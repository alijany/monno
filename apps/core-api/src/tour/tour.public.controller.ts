import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CodedThrottlerGuard } from 'src/libs/error/error.guard.throttler';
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
 * The app registers `ThrottlerModule` but no global guard, so nothing is rate
 * limited today; an unauthenticated endpoint is the first place that matters,
 * hence the explicit guard here. The limit is set for human browsing.
 */
@Controller('public/tours')
@UseGuards(CodedThrottlerGuard)
@Throttle({ default: { limit: 60, ttl: 60_000 } })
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
