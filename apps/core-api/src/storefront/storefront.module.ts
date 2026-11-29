import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';
import { PartnerModule } from 'src/partner/partner.module';
import { S3StorageModule } from 'src/storage/s3-storage.module';
import { StorefrontPageEntity } from './storefront-page.entity';
import { StorefrontPageController } from './storefront-page.controller';
import { StorefrontPageService } from './storefront-page.service';
import { StorefrontPublicController } from './storefront.public.controller';
import { StorefrontService } from './storefront.service';

/**
 * Partner storefronts: the public read model (E10-4) and the partner's own
 * page document (E10-6). Reads partners, selections, offers and tours by
 * entity with the shared listing and projection rules, and uses the partner
 * module only for the approved-caller check, so no module depends back on
 * this one.
 */
@Module({
  imports: [
    MikroOrmModule.forFeature([StorefrontPageEntity]),
    PartnerModule,
    S3StorageModule,
  ],
  controllers: [StorefrontPublicController, StorefrontPageController],
  providers: [StorefrontService, StorefrontPageService],
})
export class StorefrontModule {}
