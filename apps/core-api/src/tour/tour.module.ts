import { MikroOrmModule } from '@mikro-orm/nestjs';
import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { AgencyChannelEntity } from 'src/agency/agency-channel.entity';
import { AgencyEntity } from 'src/agency/agency.entity';
import { AgencyModule } from 'src/agency/agency.module';
import { CrawlerModule } from 'src/crawler/crawler.module';
import { ExchangeRateModule } from 'src/exchange-rate/exchange-rate.module';
import { HotelModule } from 'src/hotel/hotel.module';
import { LocationsModule } from 'src/locations/locations.module';
import { S3StorageModule } from 'src/storage/s3-storage.module';
import { TourAssetService } from './tour.asset.service';
import { TourImageMirrorService } from './tour.image-mirror.service';
import { TourController } from './tour.controller';
import { TourChangeEntity } from './tour-change.entity';
import { TourDepartureEntity } from './tour-departure.entity';
import { TourDepartureService } from './tour.departure.service';
import { TourEntity } from './tour.entity';
import { TourHotelMatchService } from './tour.hotel-match.service';
import { TourVariantEntity } from './tour-variant.entity';
import { TourMeController } from './tour.me.controller';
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
    HttpModule,
    MikroOrmModule.forFeature([
      TourEntity,
      TourVariantEntity,
      TourDepartureEntity,
      TourChangeEntity,
      AgencyEntity,
      AgencyChannelEntity,
    ]),
    // For `AgencyService` — the agency-scoped controller resolves the caller's
    // agency the same way the planner does. AgencyModule imports no module, so
    // this edge is one-way.
    AgencyModule,
    CrawlerModule,
    // For `HotelCatalogService`: which hotels an agency's tour may select.
    HotelModule,
    LocationsModule,
    // Photos on hand-entered tours (E4-4) — the same object store the publish
    // path uses, a different folder and a different set of accepted types.
    S3StorageModule,
    // Ranks mixed-currency hotel options when the sink and manual entry
    // derive a tour's price range.
    ExchangeRateModule,
  ],
  providers: [
    TourService,
    TourPublicService,
    TourSink,
    TourHotelMatchService,
    TourCrawlRegistration,
    TourAssetService,
    TourImageMirrorService,
    TourDepartureService,
  ],
  // TourMeController first: `/tours/me` must match before `/tours/:id`.
  controllers: [TourMeController, TourController, TourPublicController],
  exports: [TourService],
})
export class TourModule {}
