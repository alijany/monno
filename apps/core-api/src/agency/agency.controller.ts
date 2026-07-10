import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { RolesGuard } from 'src/auth/guards/roles.guard';
import { Role } from 'src/roles/roles.constants';
import { AgencyService } from './agency.service';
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

  @Get()
  async list() {
    const [items, total] = await this.agencyService.findAll(
      {},
      { orderBy: { created_at: 'ASC' } },
    );
    return { items, total };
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
