import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import { validationPipes } from 'src/libs/error/error.pipe.validation';
import {
  PublicStorefront,
  StorefrontQueryDto,
  StorefrontTourDetail,
  StorefrontToursQueryDto,
  StorefrontToursResponse,
} from './dtos/storefront.dto';
import { StorefrontService } from './storefront.service';

/**
 * Partner storefronts, unauthenticated (E10-4). Not rate limited for now, for
 * the same reason as the public tour listing it mirrors (`TourPublicController`).
 */
@Controller('public/storefronts')
export class StorefrontPublicController {
  constructor(private readonly storefronts: StorefrontService) {}

  @Get(':slug')
  get(
    @Param('slug') slug: string,
    @Query(...validationPipes) query: StorefrontQueryDto,
  ): Promise<PublicStorefront> {
    return this.storefronts.get(slug, query.language);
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
  ): Promise<StorefrontTourDetail> {
    return this.storefronts.tour(slug, tourId);
  }
}
