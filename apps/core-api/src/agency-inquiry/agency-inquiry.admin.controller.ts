import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Query,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { RolesGuard } from 'src/auth/guards/roles.guard';
import { Role } from 'src/roles/roles.constants';
import { UserEntity } from 'src/user/user.entity';
import { AgencyInquiryStatus } from './agency-inquiry.constants';
import { AgencyInquiryService } from './agency-inquiry.service';
import {
  toAgencyInquiryItem,
  UpdateAgencyInquiryDto,
} from './dtos/agency-inquiry.dto';

@Controller('agency-inquiries')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class AgencyInquiryAdminController {
  constructor(private readonly inquiryService: AgencyInquiryService) {}

  @Get()
  async list(@Query('status') status?: AgencyInquiryStatus) {
    if (status && !Object.values(AgencyInquiryStatus).includes(status)) {
      throw new BadRequestException(`Unknown inquiry status: ${status}`);
    }

    const items = (await this.inquiryService.list(status)).map(
      toAgencyInquiryItem,
    );
    return { items, total: items.length };
  }

  @Patch(':id')
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateAgencyInquiryDto,
    @CurrentUser() user: UserEntity,
  ) {
    return {
      inquiry: toAgencyInquiryItem(
        await this.inquiryService.updateStatus(id, dto, user),
      ),
    };
  }
}
