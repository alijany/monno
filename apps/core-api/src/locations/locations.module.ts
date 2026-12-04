import { BullModule } from '@nestjs/bull';
import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';
import { CityEntity } from './city.entity';
import { CountryEntity } from './country.entity';
import { LocationAliasEntity } from './location-alias.entity';
import { LocationImportRunEntity } from './location-import-run.entity';
import { LocationImportProcessor } from './location-import.processor';
import { LocationImportService } from './location-import.service';
import { LocationSearchEntity } from './location-search.entity';
import { LocationSearchService } from './location-search.service';
import { LocationsAdminController } from './locations-admin.controller';
import { LocationsAdminService } from './locations-admin.service';
import { LOCATION_IMPORTS_QUEUE } from './locations.constants';
import { LocationsController } from './locations.controller';
import { LocationResolverService } from './locations.resolver.service';
import { LocationsService } from './locations.service';
import { ProvinceEntity } from './province.entity';

/**
 * Country/province/city reference data, imported from GeoNames and edited by
 * platform admins (docs/engine/locations.md), plus the free-text resolver that
 * maps extracted place names onto it (docs/engine/tour-destination-resolution.md).
 */
@Module({
  imports: [
    BullModule.registerQueue({ name: LOCATION_IMPORTS_QUEUE }),
    MikroOrmModule.forFeature([
      CountryEntity,
      ProvinceEntity,
      CityEntity,
      LocationAliasEntity,
      LocationImportRunEntity,
      LocationSearchEntity,
    ]),
  ],
  providers: [
    LocationsService,
    LocationResolverService,
    LocationsAdminService,
    LocationImportService,
    LocationImportProcessor,
    LocationSearchService,
  ],
  controllers: [LocationsController, LocationsAdminController],
  exports: [LocationsService, LocationResolverService],
})
export class LocationsModule {}
