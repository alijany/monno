import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { RolesGuard } from 'src/auth/guards/roles.guard';
import { Role } from 'src/roles/roles.constants';
import {
  CreateTourDto,
  ListToursQueryDto,
  SetDeparturesAvailabilityDto,
  SetVariantAvailabilityDto,
  UpdateTourDto,
} from './dtos/tour.dto';
import {
  ConfirmCrawledHotelDto,
  ListHotelMatchGroupsQueryDto,
  ListHotelMatchesQueryDto,
} from './dtos/tour-hotel-match.dto';
import { TourHotelMatchService } from './tour.hotel-match.service';
import { TourService } from './tour.service';
import {
  formPipes,
  validationPipes,
} from 'src/libs/error/error.pipe.validation';

/**
 * Admin-guarded for M1. Agency-scoped access ("تورهای من", E4-4) follows
 * once agency↔user membership exists (E4-1).
 */
@Controller('tours')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class TourController {
  constructor(
    private readonly tourService: TourService,
    private readonly hotelMatches: TourHotelMatchService,
  ) {}

  @Get()
  list(@Query(...validationPipes) query: ListToursQueryDto) {
    return this.tourService.list(query);
  }

  /** Crawled hotel options the catalog could not link, with the reason. */
  @Get('hotel-matches')
  listHotelMatches(@Query(...validationPipes) query: ListHotelMatchesQueryDto) {
    return this.hotelMatches.listUnmatched(query);
  }

  @Get('hotel-matches/groups')
  listHotelMatchGroups(
    @Query(...validationPipes) query: ListHotelMatchGroupsQueryDto,
  ) {
    return this.hotelMatches.listGroups(query);
  }

  @Post('hotel-matches/groups/:variantId/confirm')
  confirmCrawledHotel(
    @Param('variantId', ParseIntPipe) variantId: number,
    @Body(...validationPipes) dto: ConfirmCrawledHotelDto,
  ) {
    return this.hotelMatches.confirmGroup(variantId, dto);
  }

  @Get(':id')
  get(@Param('id', ParseIntPipe) id: number) {
    return this.tourService.getByIdOrThrow(id);
  }

  /** Manual entry (E1-6 groundwork). */
  @Post()
  create(@Body(...formPipes) dto: CreateTourDto) {
    return this.tourService.createAdminManual(dto);
  }

  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body(...formPipes) dto: UpdateTourDto,
  ) {
    return this.tourService.updateAdminTour(id, dto);
  }

  /** Dates full, or back on sale — "پر شد / باز شد". */
  @Put(':id/availability')
  async setDeparturesAvailability(
    @Param('id', ParseIntPipe) id: number,
    @Body(...formPipes) dto: SetDeparturesAvailabilityDto,
  ) {
    await this.tourService.setDeparturesSoldOut(
      id,
      dto.departureIds,
      dto.soldOut,
    );
    return { success: true };
  }

  /** The same for one hotel option, on every date. */
  @Put(':id/variants/:variantId/availability')
  async setVariantAvailability(
    @Param('id', ParseIntPipe) id: number,
    @Param('variantId', ParseIntPipe) variantId: number,
    @Body(...formPipes) dto: SetVariantAvailabilityDto,
  ) {
    await this.tourService.setVariantSoldOut(id, variantId, dto.soldOut);
    return { success: true };
  }

  @Delete(':id')
  async remove(@Param('id', ParseIntPipe) id: number) {
    await this.tourService.remove({ id });
    return { success: true };
  }
}
