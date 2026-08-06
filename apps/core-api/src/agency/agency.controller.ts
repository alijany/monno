import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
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
import { AgencyStatus } from './agency.constants';
import { AgencyService } from './agency.service';
import {
  ChangeAgencyStatusDto,
  toAgencyReviewItem,
} from './dtos/agency-review.dto';
import {
  CreateAgencyChannelDto,
  CreateAgencyDto,
  UpdateAgencyChannelDto,
  UpdateAgencyDto,
} from './dtos/agency.dto';

@Controller('agencies')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class AgencyController {
  constructor(private readonly agencyService: AgencyService) {}

  @Post()
  create(@Body() dto: CreateAgencyDto) {
    return this.agencyService.create(dto);
  }

  /**
   * The review queue (E4-9). Each item carries the agency's website channel and
   * Instagram connection, so deciding on one doesn't mean stitching three
   * endpoints together. `status` is optional and unfiltered by default — the
   * tour and crawler dashboards read this same route for their agency pickers.
   */
  @Get()
  async list(@Query('status') status?: AgencyStatus) {
    if (status && !Object.values(AgencyStatus).includes(status)) {
      throw new BadRequestException(`Unknown agency status: ${status}`);
    }

    const rows = await this.agencyService.listForReview(status);
    const items = rows.map(({ agency, channels, account }) =>
      toAgencyReviewItem(agency, channels, account),
    );

    return { items, total: items.length };
  }

  /**
   * Activate or suspend, with the reason recorded. Its own route rather than the
   * generic `PATCH :id`, because the whole point of E4-9 is that a status change
   * cannot happen without a stated reason — and an optional field on the shared
   * update DTO could not enforce that.
   */
  @Patch(':id/status')
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
  async changeStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ChangeAgencyStatusDto,
    @CurrentUser() user: UserEntity,
  ) {
    const agency = await this.agencyService.changeStatus(id, dto, user);

    return {
      agency: toAgencyReviewItem(
        agency,
        await this.agencyService.listChannels(id),
        await this.agencyService.findInstagramAccount(id),
      ),
    };
  }

  @Get(':id')
  get(@Param('id', ParseIntPipe) id: number) {
    return this.agencyService.getByIdOrThrow(id);
  }

  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateAgencyDto) {
    return this.agencyService.updateOne({ id }, dto);
  }

  @Delete(':id')
  async remove(@Param('id', ParseIntPipe) id: number) {
    await this.agencyService.remove({ id });
    return { success: true };
  }

  // --- channels ---

  @Get(':id/channels')
  async listChannels(@Param('id', ParseIntPipe) id: number) {
    return { items: await this.agencyService.listChannels(id) };
  }

  @Post(':id/channels')
  addChannel(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateAgencyChannelDto,
  ) {
    return this.agencyService.addChannel(id, dto);
  }

  @Patch('channels/:channelId')
  updateChannel(
    @Param('channelId', ParseIntPipe) channelId: number,
    @Body() dto: UpdateAgencyChannelDto,
  ) {
    return this.agencyService.updateChannel(channelId, dto);
  }

  @Delete('channels/:channelId')
  async removeChannel(@Param('channelId', ParseIntPipe) channelId: number) {
    await this.agencyService.removeChannel(channelId);
    return { success: true };
  }
}
