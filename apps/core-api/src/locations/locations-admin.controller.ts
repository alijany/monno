import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { RolesGuard } from 'src/auth/guards/roles.guard';
import {
  formPipes,
  validationPipes,
} from 'src/libs/error/error.pipe.validation';
import { Role } from 'src/roles/roles.constants';
import { UserEntity } from 'src/user/user.entity';
import {
  CreateCityDto,
  ListAdminCitiesQueryDto,
  StartLocationImportDto,
  toLocationImportRun,
  UpdateCityDto,
  UpdateCountryDto,
} from './dtos/locations-admin.dto';
import { LocationImportService } from './location-import.service';
import { LocationSearchService } from './location-search.service';
import { LocationsAdminService } from './locations-admin.service';
import { LocationImportTrigger } from './locations.constants';

const RECENT_IMPORTS = 10;

/** Managing the catalogue: platform admins only, unlike the public reads. */
@Controller('locations/admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class LocationsAdminController {
  constructor(
    private readonly locations: LocationsAdminService,
    private readonly imports: LocationImportService,
    private readonly searches: LocationSearchService,
  ) {}

  @Get('cities')
  listCities(@Query(...validationPipes) query: ListAdminCitiesQueryDto) {
    return this.locations.listCities(query);
  }

  @Get('cities/:id')
  getCity(@Param('id', ParseIntPipe) id: number) {
    return this.locations.getCity(id);
  }

  @Post('cities')
  createCity(@Body(...formPipes) dto: CreateCityDto) {
    return this.locations.createCity(dto);
  }

  @Patch('cities/:id')
  updateCity(
    @Param('id', ParseIntPipe) id: number,
    @Body(...formPipes) dto: UpdateCityDto,
  ) {
    return this.locations.updateCity(id, dto);
  }

  @Get('countries')
  listCountries() {
    return this.locations.listCountries();
  }

  @Patch('countries/:id')
  updateCountry(
    @Param('id', ParseIntPipe) id: number,
    @Body(...formPipes) dto: UpdateCountryDto,
  ) {
    return this.locations.updateCountry(id, dto);
  }

  @Get('imports')
  async listImports() {
    const runs = await this.imports.recent(RECENT_IMPORTS);
    return runs.map(toLocationImportRun);
  }

  /** Start an import, or return the one already active (`created: false`). */
  @Post('imports')
  async startImport(
    @CurrentUser() user: UserEntity,
    @Body(...formPipes) dto: StartLocationImportDto,
  ) {
    const { run, created } = await this.imports.enqueue({
      trigger: LocationImportTrigger.DASHBOARD,
      countryIso2: dto.countryIso2,
      requestedById: user.id,
    });
    return { created, run: toLocationImportRun(run) };
  }

  /** The last 30 days of destination-box searches; see §Search insights. */
  @Get('searches')
  searchReport() {
    return this.searches.report();
  }
}
