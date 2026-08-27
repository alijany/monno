import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CodedThrottlerGuard } from 'src/libs/error/error.guard.throttler';
import { AgencyInquiryService } from './agency-inquiry.service';
import { CreateAgencyInquiryDto } from './dtos/agency-inquiry.dto';
import { formPipes } from 'src/libs/error/error.pipe.validation';

@Controller('agency-inquiries')
export class AgencyInquiryPublicController {
  constructor(private readonly inquiryService: AgencyInquiryService) {}

  /** Public and deliberately rate-limited: this is a human-contact inbox. */
  @Post()
  @UseGuards(CodedThrottlerGuard)
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  async create(
    @Body(...formPipes)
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
