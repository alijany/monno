import {
  Body,
  Controller,
  Post,
  UseGuards,
  ValidationPipe,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { NormalizeNumbersPipe } from 'src/libs/utils/pipe.normalizeNumbers';
import { AgencyInquiryService } from './agency-inquiry.service';
import { CreateAgencyInquiryDto } from './dtos/agency-inquiry.dto';

@Controller('agency-inquiries')
export class AgencyInquiryPublicController {
  constructor(private readonly inquiryService: AgencyInquiryService) {}

  /** Public and deliberately rate-limited: this is a human-contact inbox. */
  @Post()
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  async create(
    @Body(
      NormalizeNumbersPipe,
      new ValidationPipe({ transform: true, whitelist: true }),
    )
    dto: CreateAgencyInquiryDto,
  ) {
    const inquiry = await this.inquiryService.createInquiry(dto);
    return {
      id: inquiry.id,
      status: inquiry.status,
      createdAt: inquiry.created_at,
    };
  }
}
