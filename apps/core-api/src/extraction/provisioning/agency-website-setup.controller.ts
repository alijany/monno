import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { RolesGuard } from 'src/auth/guards/roles.guard';
import { Role } from 'src/roles/roles.constants';
import { AgencyWebsiteSetupService } from './agency-website-setup.service';
import { SetupAgencyWebsiteCrawlDto } from './dtos/agency-website-setup.dto';

/**
 * Provisioning door for real agency websites: the one place where an approved
 * address plus a hand-written recipe becomes a scheduled crawl.
 *
 * Keyed on the *channel*, not on an agency or a name typed into a form — the
 * channel is the record that carries the consent, the acceptance decision, and
 * the address, so binding the route to it is what stops the three from being
 * supplied separately and disagreeing.
 */
@Controller('extraction/agency-websites')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class AgencyWebsiteSetupController {
  constructor(private readonly setup: AgencyWebsiteSetupService) {}

  /** What is configured, what is missing, and what is blocking it. */
  @Get(':channelId/setup')
  describe(@Param('channelId', ParseIntPipe) channelId: number) {
    return this.setup.describe(channelId);
  }

  /** Idempotent: creates only what is missing, and never a second target. */
  @Post(':channelId/setup')
  @UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
  configure(
    @Param('channelId', ParseIntPipe) channelId: number,
    @Body() dto: SetupAgencyWebsiteCrawlDto,
  ) {
    return this.setup.setup(channelId, dto);
  }
}
