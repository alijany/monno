import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';
import { AgencyModule } from 'src/agency/agency.module';
import { LocationsModule } from 'src/locations/locations.module';
import { HotelAliasEntity } from './hotel-alias.entity';
import { HotelAdminController } from './hotel-admin.controller';
import { HotelAdminService } from './hotel-admin.service';
import { HotelCatalogController } from './hotel-catalog.controller';
import { HotelCatalogService } from './hotel-catalog.service';
import { HotelEntity } from './hotel.entity';
import { NamadDownloadEntity } from './namad/namad-download.entity';
import { NamadDownloadService } from './namad/namad-download.service';
import { NamadImportController } from './namad/namad-import.controller';
import { NamadImportPlanner } from './namad/namad-import.planner';
import { NamadImportRunEntity } from './namad/namad-import-run.entity';
import { NamadImportService } from './namad/namad-import.service';
import { NamadLocalityEntity } from './namad/namad-locality.entity';

/**
 * The shared hotel catalog that tour options point at
 * (docs/engine/tour-variants-and-pricing.md §Shared hotel catalog).
 */
@Module({
  imports: [
    MikroOrmModule.forFeature([
      HotelEntity,
      HotelAliasEntity,
      NamadDownloadEntity,
      NamadImportRunEntity,
      NamadLocalityEntity,
    ]),
    // For `AgencyService`, which the agency-scoped guards inject.
    AgencyModule,
    LocationsModule,
  ],
  providers: [
    HotelAdminService,
    HotelCatalogService,
    NamadDownloadService,
    NamadImportPlanner,
    NamadImportService,
  ],
  controllers: [
    HotelAdminController,
    HotelCatalogController,
    NamadImportController,
  ],
  // The tour module checks every hotel a tour write selects.
  exports: [HotelCatalogService],
})
export class HotelModule {}
