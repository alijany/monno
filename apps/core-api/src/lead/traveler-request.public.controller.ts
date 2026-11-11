import {
  Body,
  Controller,
  Param,
  ParseIntPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CodedThrottlerGuard } from 'src/libs/error/error.guard.throttler';
import { formPipes } from 'src/libs/error/error.pipe.validation';
import {
  CreateTravelerRequestDto,
  TravelerRequestReceipt,
} from './dtos/traveler-request.dto';
import { TravelerRequestService } from './traveler-request.service';

/**
 * A traveler's request about one public tour (E7-9). Unauthenticated, so it
 * carries the same explicit limit as the public agency-inquiry form: three a
 * minute per client. A separate class from `TourPublicController`, whose
 * browsing limit is twenty times higher.
 *
 * The answer is only an opaque receipt; there is no public way to look a
 * request up again.
 */
@Controller('public/tours')
export class TravelerRequestPublicController {
  constructor(private readonly requests: TravelerRequestService) {}

  @Post(':id/requests')
  @UseGuards(CodedThrottlerGuard)
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  create(
    @Param('id', ParseIntPipe) tourId: number,
    @Body(...formPipes) dto: CreateTravelerRequestDto,
  ): Promise<TravelerRequestReceipt> {
    return this.requests.submit(tourId, dto);
  }
}
