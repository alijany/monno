import {
  Body,
  Controller,
  Delete,
  Get,
  Post,
  Put,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { NormalizeNumbersPipe } from 'src/libs/utils/pipe.normalizeNumbers';
import { UserEntity } from 'src/user/user.entity';
import { AgencyChannelType } from './agency.constants';
import { AgencyEntity } from './agency.entity';
import { AgencyService } from './agency.service';
import {
  CreateMyAgencyDto,
  MyAgencyResponse,
  SetMyWebsiteDto,
  SetWebsiteDeclinedDto,
  toMyAgencyResponse,
  UpsertMyAgencyDto,
} from './dtos/agency-me.dto';

/**
 * The agency's own account surface (E4-1) — scoped to the caller's agency,
 * never addressable by id. Separate from the admin {@link AgencyController} for
 * the same reason the public tour controller is separate: an agency-facing
 * endpoint must be incapable of reaching another agency's row or our internal
 * fields, and that is easier to guarantee with a different door than with
 * conditional guards on the same one.
 *
 * Registered ahead of the admin controller in the module so `/agencies/me`
 * is matched before `/agencies/:id`.
 */
@Controller('agencies/me')
@UseGuards(JwtAuthGuard)
@UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
export class AgencyMeController {
  constructor(private readonly agencyService: AgencyService) {}

  /**
   * `{ agency: null }` (not 404) before signup: "no agency yet" is a normal
   * state of the setup flow, and an envelope keeps the response shape stable
   * whether or not one exists.
   */
  @Get()
  async get(
    @CurrentUser() user: UserEntity,
  ): Promise<{ agency: MyAgencyResponse | null }> {
    const agency = await this.agencyService.findByOwner(user.id);

    return { agency: agency ? await this.present(agency) : null };
  }

  @Post()
  async create(
    @CurrentUser() user: UserEntity,
    @Body(NormalizeNumbersPipe) dto: CreateMyAgencyDto,
  ): Promise<{ agency: MyAgencyResponse }> {
    const agency = await this.agencyService.createForOwner(user.id, dto);
    return { agency: await this.present(agency) };
  }

  /**
   * Identity only. The website is deliberately not editable here — `whitelist`
   * strips it — so that correcting a phone number can never carry a change of
   * crawl consent with it. {@link setWebsite} is that act's own door.
   */
  @Put()
  async update(
    @CurrentUser() user: UserEntity,
    @Body(NormalizeNumbersPipe) dto: UpsertMyAgencyDto,
  ): Promise<{ agency: MyAgencyResponse }> {
    const agency = await this.agencyService.updateForOwner(user.id, dto);
    return { agency: await this.present(agency) };
  }

  @Put('website')
  async setWebsite(
    @CurrentUser() user: UserEntity,
    @Body(NormalizeNumbersPipe) dto: SetMyWebsiteDto,
  ): Promise<{ agency: MyAgencyResponse }> {
    const agency = await this.agencyService.getByOwnerOrThrow(user.id);
    await this.agencyService.setWebsiteChannel(
      agency,
      dto.url,
      dto.crawlConsent ?? false,
    );

    return { agency: await this.present(agency) };
  }

  @Delete('website')
  async removeWebsite(
    @CurrentUser() user: UserEntity,
  ): Promise<{ agency: MyAgencyResponse }> {
    const agency = await this.agencyService.getByOwnerOrThrow(user.id);
    await this.agencyService.clearWebsiteChannel(agency);

    return { agency: await this.present(agency) };
  }

  /**
   * "We have no website", and its undo (E4-11). Its own door rather than a
   * field on {@link update} for the same reason the address is: it answers a
   * different question from the agency's identity, and bundling it would let a
   * phone-number correction silently re-answer it.
   */
  @Put('website/declined')
  async setWebsiteDeclined(
    @CurrentUser() user: UserEntity,
    @Body() dto: SetWebsiteDeclinedDto,
  ): Promise<{ agency: MyAgencyResponse }> {
    const agency = await this.agencyService.getByOwnerOrThrow(user.id);
    await this.agencyService.setWebsiteDeclined(agency, dto.declined);

    return { agency: await this.present(agency) };
  }

  /** Every response carries the agency's channel-derived state, so one key refreshes it all. */
  private async present(agency: AgencyEntity): Promise<MyAgencyResponse> {
    const channels = await this.agencyService.listChannels(agency.id);
    const website = channels.find(
      (channel) => channel.type === AgencyChannelType.WEBSITE,
    );

    return toMyAgencyResponse(
      agency,
      channels,
      website ? await this.agencyService.countChannelTours(website.id) : 0,
    );
  }
}
