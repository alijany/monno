import {
  Body,
  Controller,
  Delete,
  Get,
  Post,
  Put,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import { NormalizeNumbersPipe } from 'src/libs/utils/pipe.normalizeNumbers';
import { UserEntity } from 'src/user/user.entity';
import { AgencyContext } from './agency.context';
import { AgencyChannelType } from './agency.constants';
import { AgencyEntity } from './agency.entity';
import { AgencyPermission } from './agency.permissions';
import { AgencyService } from './agency.service';
import {
  CurrentAgency,
  CurrentAgencyContext,
} from './decorators/current-agency.decorator';
import {
  AgencyScoped,
  RequireAgencyPermission,
} from './decorators/require-agency-permission.decorator';
import { MyMembershipResponse } from './dtos/agency-member.dto';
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
 * Which agency, and what the caller may do in it, is resolved by
 * `@AgencyScoped()` — the caller's membership row, never a request parameter.
 *
 * Registered ahead of the admin controller in the module so `/agencies/me`
 * is matched before `/agencies/:id`.
 */
@Controller('agencies/me')
@AgencyScoped(AgencyPermission.AGENCY_READ)
@UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
export class AgencyMeController {
  constructor(private readonly agencyService: AgencyService) {}

  /**
   * `{ agency: null }` (not 404) before signup: "no agency yet" is a normal
   * state of the setup flow, and an envelope keeps the response shape stable
   * whether or not one exists.
   *
   * Carries the caller's own membership, so the panel can hide what they cannot
   * do from the permission list rather than re-deriving the rules client-side.
   */
  @Get()
  @RequireAgencyPermission()
  async get(
    @CurrentAgency({ optional: true }) agency: AgencyEntity | null,
    @CurrentAgencyContext() context: AgencyContext | null,
  ): Promise<{
    agency: MyAgencyResponse | null;
    membership: MyMembershipResponse | null;
  }> {
    return {
      agency: agency ? await this.present(agency) : null,
      membership: context
        ? { role: context.role, permissions: [...context.permissions] }
        : null,
    };
  }

  /**
   * Signup. The one route here that runs before any membership exists, so it
   * requires none — the empty `@RequireAgencyPermission()` overrides the
   * class-level default, and the ownership row is created with the agency.
   */
  @Post()
  @RequireAgencyPermission()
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
  @RequireAgencyPermission(AgencyPermission.AGENCY_UPDATE)
  async update(
    @CurrentAgency() agency: AgencyEntity,
    @Body(NormalizeNumbersPipe) dto: UpsertMyAgencyDto,
  ): Promise<{ agency: MyAgencyResponse }> {
    await this.agencyService.updateIdentity(agency, dto);
    return { agency: await this.present(agency) };
  }

  @Put('website')
  @RequireAgencyPermission(AgencyPermission.CHANNEL_MANAGE)
  async setWebsite(
    @CurrentAgency() agency: AgencyEntity,
    @Body(NormalizeNumbersPipe) dto: SetMyWebsiteDto,
  ): Promise<{ agency: MyAgencyResponse }> {
    await this.agencyService.setWebsiteChannel(
      agency,
      dto.url,
      dto.crawlConsent ?? false,
    );

    return { agency: await this.present(agency) };
  }

  @Delete('website')
  @RequireAgencyPermission(AgencyPermission.CHANNEL_MANAGE)
  async removeWebsite(
    @CurrentAgency() agency: AgencyEntity,
  ): Promise<{ agency: MyAgencyResponse }> {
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
  @RequireAgencyPermission(AgencyPermission.CHANNEL_MANAGE)
  async setWebsiteDeclined(
    @CurrentAgency() agency: AgencyEntity,
    @Body() dto: SetWebsiteDeclinedDto,
  ): Promise<{ agency: MyAgencyResponse }> {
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
