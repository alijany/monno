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
import { Roles } from 'src/auth/decorators/roles.decorator';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { RolesGuard } from 'src/auth/guards/roles.guard';
import {
  formPipes,
  validationPipes,
} from 'src/libs/error/error.pipe.validation';
import { Role } from 'src/roles/roles.constants';
import {
  CreateHotelDto,
  HotelDuplicatesQueryDto,
  LinkHotelDto,
  ListAdminHotelsQueryDto,
  UpdateHotelDto,
} from './dtos/hotel-admin.dto';
import {
  AdminSearchHotelsQueryDto,
  CatalogHotel,
} from './dtos/hotel-catalog.dto';
import { HotelAdminService } from './hotel-admin.service';
import { HotelCatalogService } from './hotel-catalog.service';

/** Managing the shared hotel catalog: platform admins only. */
@Controller('hotels/admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class HotelAdminController {
  constructor(
    private readonly hotels: HotelAdminService,
    private readonly catalog: HotelCatalogService,
  ) {}

  @Get()
  list(@Query(...validationPipes) query: ListAdminHotelsQueryDto) {
    return this.hotels.list(query);
  }

  /**
   * The tour form's hotel picker, as the tour's agency would see it: the
   * same visibility its own tour write is checked against.
   */
  @Get('catalog')
  catalogSearch(
    @Query(...validationPipes) query: AdminSearchHotelsQueryDto,
  ): Promise<CatalogHotel[]> {
    const { agencyId, ...search } = query;
    return this.catalog.search(agencyId ?? null, search);
  }

  /** Hotels that already use one of the given names; read before saving. */
  @Get('duplicates')
  duplicates(@Query(...validationPipes) query: HotelDuplicatesQueryDto) {
    return this.hotels.duplicates(query);
  }

  @Get(':id')
  get(@Param('id', ParseIntPipe) id: number) {
    return this.hotels.get(id);
  }

  @Post()
  create(@Body(...formPipes) dto: CreateHotelDto) {
    return this.hotels.create(dto);
  }

  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body(...formPipes) dto: UpdateHotelDto,
  ) {
    return this.hotels.update(id, dto);
  }

  /** Share an agency's pending proposal with every agency. */
  @Post(':id/approve')
  approve(@Param('id', ParseIntPipe) id: number) {
    return this.hotels.approve(id);
  }

  /** A pending proposal is an existing hotel: repoint its options there. */
  @Post(':id/link')
  link(
    @Param('id', ParseIntPipe) id: number,
    @Body(...validationPipes) dto: LinkHotelDto,
  ) {
    return this.hotels.link(id, dto);
  }
}
