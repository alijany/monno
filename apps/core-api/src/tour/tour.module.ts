import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';
import { AgencyChannelEntity } from 'src/agency/agency-channel.entity';
import { AgencyEntity } from 'src/agency/agency.entity';
import { CrawlerModule } from 'src/crawler/crawler.module';
import { LocationsModule } from 'src/locations/locations.module';
import { TourController } from './tour.controller';
import { TourEntity } from './tour.entity';
import { TourVariantEntity } from './tour-variant.entity';
import { TourPublicController } from './tour.public.controller';
import { TourPublicService } from './tour.public.service';
import { TourCrawlRegistration } from './tour.registration';
import { TourService } from './tour.service';
import { TourSink } from './tour.sink';

/**
 * The tour engine's domain store (E1-1): the single schema every service
 * reads from, its read/manual-entry API, and the crawl sink connecting the
 * generic engine to it.
 */
@Module({
  imports: [
    MikroOrmModule.forFeature([
      TourEntity,
      TourVariantEntity,
      AgencyEntity,
      AgencyChannelEntity,
    ]),
    CrawlerModule,
    LocationsModule,
  ],
  providers: [TourService, TourPublicService, TourSink, TourCrawlRegistration],
  controllers: [TourController, TourPublicController],
  exports: [TourService],
})
export class TourModule {}
