import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CodedThrottlerGuard } from 'src/libs/error/error.guard.throttler';
import {
  formPipes,
  validationPipes,
} from 'src/libs/error/error.pipe.validation';
import {
  ListCountriesQueryDto,
  ListProvincesQueryDto,
  RecordPlaceSearchDto,
  SearchCitiesQueryDto,
  SearchPlacesQueryDto,
} from './dtos/locations.dto';
import { LocationSearchService } from './location-search.service';
import { LocationsService } from './locations.service';

/**
 * Public, unauthenticated reference-data reads (docs/engine/e9-locations.md) —
 * like nothing else in the repo, this endpoint needs no `RolesGuard`: it's
 * GeoNames data, not anything belonging to a tenant.
 */
@Controller('locations')
export class LocationsController {
  constructor(
    private readonly locationsService: LocationsService,
    private readonly searches: LocationSearchService,
  ) {}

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

  /**
   * How one destination-box search ended (docs/engine/locations.md §Search
   * insights). Public and anonymous: a signed-in caller's token is never read,
   * and nothing about the caller is stored.
   */
  @Post('places/searches')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(CodedThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async recordPlaceSearch(@Body(...formPipes) dto: RecordPlaceSearchDto) {
    await this.searches.record(dto);
  }
}
