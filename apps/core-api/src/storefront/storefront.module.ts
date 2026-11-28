import { Module } from '@nestjs/common';
import { StorefrontPublicController } from './storefront.public.controller';
import { StorefrontService } from './storefront.service';

/**
 * Public partner storefronts (E10-4). Reads partners, selections, offers and
 * tours by entity with the shared listing and projection rules, so no other
 * module depends back on this one.
 */
@Module({
  controllers: [StorefrontPublicController],
  providers: [StorefrontService],
})
export class StorefrontModule {}
