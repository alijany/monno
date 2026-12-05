import { BullModule } from '@nestjs/bull';
import { ProductCapabilitiesModule } from './product-capabilities/product-capabilities.module';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule } from '@nestjs/throttler';
import { AgencyInquiryModule } from './agency-inquiry/agency-inquiry.module';
import { AgencyModule } from './agency/agency.module';
import { AiModule } from './ai/ai.module';
import { AuthModule } from './auth/auth.module';
import { CrawlerModule } from './crawler/crawler.module';
import { ExchangeRateModule } from './exchange-rate/exchange-rate.module';
import { ExtractionModule } from './extraction/extraction.module';
import { EngagementModule } from './engagement/engagement.module';
import { HealthModule } from './health/health.module';
import { InstagramModule } from './instagram/instagram.module';
import { LeadModule } from './lead/lead.module';
import { FeatureInterestModule } from './feature-interest/feature-interest.module';
import { HotelModule } from './hotel/hotel.module';
import { LocationsModule } from './locations/locations.module';
import { TourModule } from './tour/tour.module';
import { TourOrderModule } from './tour-order/tour-order.module';
import { CryptoModule } from './libs/crypto/crypto.module';
import { postgresModuleFactory } from './libs/orm/orm.provider.base';
import { paymentModules } from './payment/payment.modules';
import { NotificationModule } from './notification/notification.module';
import { PartnerModule } from './partner/partner.module';
import { PartnerOfferModule } from './partner-offer/partner-offer.module';
import { PartnerSelectionModule } from './partner-selection/partner-selection.module';
import { StorefrontModule } from './storefront/storefront.module';
import { PublishingModule } from './publishing/publishing.module';
import { RolesModule } from './roles/roles.module';
import { S3StorageModule } from './storage/s3-storage.module';

@Module({
  imports: [
    BullModule.forRootAsync({
      useFactory: (configService: ConfigService) => ({
        redis: {
          host: configService.get('REDIS_HOST'),
          port: configService.get('REDIS_PORT'),
          password: configService.get('REDIS_PASSWORD'),
          // Logical DB index — keeps this deployment's queues off any other
          // stack sharing the same Redis instance (see REDIS_DB in .env.example).
          db: Number(configService.get('REDIS_DB') ?? 0),
        },
        // Extra guard alongside `db`: namespaces every Bull key so a shared
        // Redis stays legible per deployment.
        prefix: configService.get('REDIS_PREFIX') || 'bull',
      }),
      inject: [ConfigService],
    }),
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    ThrottlerModule.forRoot([
      {
        ttl: 60000, // 60 seconds
        limit: 10, // 10 requests per minute (global default)
      },
    ]),
    postgresModuleFactory(() => ({
      migrationsPath: './migrations',
    })),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),

    ProductCapabilitiesModule,
    CryptoModule,
    HealthModule,
    NotificationModule,
    AuthModule,
    RolesModule,
    S3StorageModule,
    CrawlerModule,
    AiModule,
    ExchangeRateModule,
    ExtractionModule,
    AgencyModule,
    AgencyInquiryModule,
    TourModule,
    InstagramModule,
    EngagementModule,
    LeadModule,
    FeatureInterestModule,
    PublishingModule,
    LocationsModule,
    HotelModule,
    PartnerModule,
    PartnerOfferModule,
    PartnerSelectionModule,
    TourOrderModule,
    StorefrontModule,
    ...paymentModules,
  ],
})
export class AppModule {}
