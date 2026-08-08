import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';
import { CityEntity } from './city.entity';
import { CountryEntity } from './country.entity';
import { LocationAliasEntity } from './location-alias.entity';
import { LocationsController } from './locations.controller';
import { LocationResolverService } from './locations.resolver.service';
import { LocationsService } from './locations.service';
import { ProvinceEntity } from './province.entity';

/**
 * Country/province/city reference data, seeded from GeoNames
 * (docs/engine/e9-locations.md), plus the free-text resolver that maps
 * extracted place names onto it (docs/engine/tour-destination-resolution.md).
 */
@Module({
  imports: [
    MikroOrmModule.forFeature([
      CountryEntity,
      ProvinceEntity,
      CityEntity,
      LocationAliasEntity,
    ]),
  ],
  providers: [LocationsService, LocationResolverService],
  controllers: [LocationsController],
  exports: [LocationsService, LocationResolverService],
})
export class LocationsModule {}
