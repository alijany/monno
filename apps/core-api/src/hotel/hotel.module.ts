import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';
import { AgencyModule } from 'src/agency/agency.module';
import { HotelAliasEntity } from './hotel-alias.entity';
import { HotelAdminController } from './hotel-admin.controller';
import { HotelAdminService } from './hotel-admin.service';
import { HotelCatalogController } from './hotel-catalog.controller';
import { HotelCatalogService } from './hotel-catalog.service';
import { HotelEntity } from './hotel.entity';

/**
 * The shared hotel catalog that tour options point at
 * (docs/engine/tour-variants-and-pricing.md §Shared hotel catalog).
 */
@Module({
  imports: [
    MikroOrmModule.forFeature([HotelEntity, HotelAliasEntity]),
    // For `AgencyService`, which the agency-scoped guards inject.
    AgencyModule,
  ],
  providers: [HotelAdminService, HotelCatalogService],
  controllers: [HotelAdminController, HotelCatalogController],
  // The tour module checks every hotel a tour write selects.
  exports: [HotelCatalogService],
})
export class HotelModule {}
