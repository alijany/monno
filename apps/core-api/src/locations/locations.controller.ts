import { Controller, Get, Query } from '@nestjs/common';
import {
  ListCountriesQueryDto,
  ListProvincesQueryDto,
  SearchCitiesQueryDto,
} from './dtos/locations.dto';
import { LocationsService } from './locations.service';

/**
 * Public, unauthenticated reference-data reads (docs/engine/e9-locations.md) —
 * like nothing else in the repo, this endpoint needs no `RolesGuard`: it's
 * GeoNames data, not anything belonging to a tenant.
 */
@Controller('locations')
export class LocationsController {
  constructor(private readonly locationsService: LocationsService) {}

  @Get('countries')
  listCountries(@Query() query: ListCountriesQueryDto) {
    return this.locationsService.listCountries(query);
  }

  @Get('provinces')
  listProvinces(@Query() query: ListProvincesQueryDto) {
    return this.locationsService.listProvinces(query);
  }

  @Get('cities')
  searchCities(@Query() query: SearchCitiesQueryDto) {
    return this.locationsService.searchCities(query);
  }
}
