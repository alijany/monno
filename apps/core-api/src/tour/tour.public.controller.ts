import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Query,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { PublicToursQueryDto } from './dtos/public-tour.dto';
import { TourPublicService } from './tour.public.service';

/**
 * The B2C face (E7-1): unauthenticated tour browsing for travelers.
 *
 * Intentionally *not* the guarded {@link TourController} with relaxed guards —
 * a separate controller and a whitelist projection keep the admin surface
 * incapable of leaking (docs/engine/e7-public-site.md §2).
 *
 * The app registers `ThrottlerModule` but no global guard, so nothing is rate
 * limited today; an unauthenticated endpoint is the first place that matters,
 * hence the explicit guard here. The limit is set for human browsing.
 */
@Controller('public/tours')
@UseGuards(ThrottlerGuard)
@Throttle({ default: { limit: 60, ttl: 60_000 } })
@UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
export class TourPublicController {
  constructor(private readonly tourPublicService: TourPublicService) {}

  @Get()
  list(@Query() query: PublicToursQueryDto) {
    return this.tourPublicService.list(query);
  }

  @Get(':id')
  get(@Param('id', ParseIntPipe) id: number) {
    return this.tourPublicService.getOneOrThrow(id);
  }
}
