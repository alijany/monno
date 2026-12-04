import { Controller, Get, Query } from '@nestjs/common';
import {
  ListCountriesQueryDto,
  ListProvincesQueryDto,
  SearchCitiesQueryDto,
  SearchPlacesQueryDto,
} from './dtos/locations.dto';
import { LocationsService } from './locations.service';
import { validationPipes } from 'src/libs/error/error.pipe.validation';

/**
 * Public, unauthenticated reference-data reads (docs/engine/e9-locations.md) —
 * like nothing else in the repo, this endpoint needs no `RolesGuard`: it's
 * GeoNames data, not anything belonging to a tenant.
 */
@Controller('locations')
export class LocationsController {
  constructor(private readonly locationsService: LocationsService) {}

  @Get('countries')
  listCountries(@Query(...validationPipes) query: ListCountriesQueryDto) {
    return this.locationsService.listCountries(query);
  }

  @Get('provinces')
  listProvinces(@Query(...validationPipes) query: ListProvincesQueryDto) {
    return this.locationsService.listProvinces(query);
  }

  @Get('cities')
  searchCities(@Query(...validationPipes) query: SearchCitiesQueryDto) {
    return this.locationsService.searchCities(query);
  }

  /** Countries and cities in one ranked list, for the destination box. */
  @Get('places')
  searchPlaces(@Query(...validationPipes) query: SearchPlacesQueryDto) {
    return this.locationsService.searchPlaces(query);
  }
}
