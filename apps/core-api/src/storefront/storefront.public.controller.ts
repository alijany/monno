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
import { validationPipes } from 'src/libs/error/error.pipe.validation';
import {
  PublicStorefront,
  StorefrontTour,
  StorefrontToursQueryDto,
  StorefrontToursResponse,
} from './dtos/storefront.dto';
import { StorefrontService } from './storefront.service';

/**
 * Partner storefronts, unauthenticated (E10-4). Throttled like the public tour
 * listing it mirrors; the storefront pages are server-fetched, so the limit is
 * per visitor only when the PWA is reached directly.
 */
@Controller('public/storefronts')
@UseGuards(CodedThrottlerGuard)
@Throttle({ default: { limit: 60, ttl: 60_000 } })
export class StorefrontPublicController {
  constructor(private readonly storefronts: StorefrontService) {}

  @Get(':slug')
  get(@Param('slug') slug: string): Promise<PublicStorefront> {
    return this.storefronts.get(slug);
  }

  @Get(':slug/tours')
  tours(
    @Param('slug') slug: string,
    @Query(...validationPipes) query: StorefrontToursQueryDto,
  ): Promise<StorefrontToursResponse> {
    return this.storefronts.tours(slug, query);
  }

  @Get(':slug/tours/:tourId')
  tour(
    @Param('slug') slug: string,
    @Param('tourId', ParseIntPipe) tourId: number,
  ): Promise<StorefrontTour> {
    return this.storefronts.tour(slug, tourId);
  }
}
