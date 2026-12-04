import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { AgencyEntity } from 'src/agency/agency.entity';
import { AgencyPermission } from 'src/agency/agency.permissions';
import { CurrentAgency } from 'src/agency/decorators/current-agency.decorator';
import { AgencyScoped } from 'src/agency/decorators/require-agency-permission.decorator';
import {
  formPipes,
  validationPipes,
} from 'src/libs/error/error.pipe.validation';
import {
  CatalogHotel,
  ProposeHotelDto,
  SearchHotelsQueryDto,
} from './dtos/hotel-catalog.dto';
import { HotelCatalogService } from './hotel-catalog.service';

/**
 * The hotel picker behind the agency's tour form. Agency-scoped like
 * `/tours/me`: what a hotel id may reveal depends on which agency asks.
 */
@Controller('hotels/me')
@AgencyScoped(AgencyPermission.TOUR_WRITE)
export class HotelCatalogController {
  constructor(private readonly catalog: HotelCatalogService) {}

  @Get()
  search(
    @CurrentAgency() agency: AgencyEntity,
    @Query(...validationPipes) query: SearchHotelsQueryDto,
  ): Promise<CatalogHotel[]> {
    return this.catalog.search(agency.id, query);
  }

  /** Another agency's pending proposal reads as not found. */
  @Get(':id')
  get(
    @CurrentAgency() agency: AgencyEntity,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<CatalogHotel> {
    return this.catalog.get(agency.id, id);
  }

  /** Returns the agency's existing pending proposal on a retry. */
  @Post('proposals')
  propose(
    @CurrentAgency() agency: AgencyEntity,
    @Body(...formPipes) dto: ProposeHotelDto,
  ): Promise<CatalogHotel> {
    return this.catalog.propose(agency.id, dto);
  }
}
