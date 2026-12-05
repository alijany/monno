import {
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
} from '@nestjs/common';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { RolesGuard } from 'src/auth/guards/roles.guard';
import { Role } from 'src/roles/roles.constants';
import { UserEntity } from 'src/user/user.entity';
import { AgencyStatus, WebsiteReviewStatus } from './agency.constants';
import { AgencyMemberService } from './agency.member.service';
import { AgencyOverviewService } from './agency.overview.service';
import { AgencyService } from './agency.service';
import { toAgencyMemberResponse } from './dtos/agency-member.dto';
import {
  AgencyAdminDetailResponse,
  ChangeAgencyStatusDto,
  ReviewWebsiteDto,
  toAgencyReviewItem,
} from './dtos/agency-review.dto';
import {
  ChangeAgencyOwnerDto,
  CreateAgencyChannelDto,
  CreateAgencyDto,
  UpdateAgencyChannelDto,
  UpdateAgencyDto,
} from './dtos/agency.dto';
import {
  CodedBadRequestException,
  CodedNotFoundException,
} from 'src/libs/error/error.exception.coded';
import { formPipes } from 'src/libs/error/error.pipe.validation';
import {
  ManagedAccountResponse,
  toManagedAccountResponse,
  UpdateManagedAccountDto,
} from 'src/managed-account/dtos/managed-account.dto';
import { ManagedAccountService } from 'src/managed-account/managed-account.service';

@Controller('agencies')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class AgencyController {
  constructor(
    private readonly agencyService: AgencyService,
    /** For the queue's owner column, which used to be an FK on the agency. */
    private readonly members: AgencyMemberService,
    /** The agency's own dashboard numbers, reused for the admin detail page. */
    private readonly overview: AgencyOverviewService,
    /** Whether the manager is a staff account, for the detail page. */
    private readonly accounts: ManagedAccountService,
  ) {}

  /**
   * Staff-side creation, optionally with the manager who will own it. Returns
   * the agency row, which is all the crawler wizard and the dashboard's create
   * form need — the latter goes straight to the detail page.
   */
  @Post()
  create(
    @Body(...formPipes) dto: CreateAgencyDto,
    @CurrentUser() user: UserEntity,
  ) {
    return this.agencyService.createByAdmin(dto, user);
  }

  /**
   * The review queue (E4-9). Each item carries the agency's website channel and
   * Instagram connection, so deciding on one doesn't mean stitching three
   * endpoints together. Both filters are optional and unfiltered by default —
   * the tour and crawler dashboards read this same route for their agency
   * pickers.
   *
   * `websiteReview` is the second, independent axis (E4-10): "which addresses
   * has nobody looked at?" — a question `status` cannot answer, because the
   * agency behind an unreviewed address is very often already active.
   */
  @Get()
  async list(
    @Query('status') status?: AgencyStatus,
    @Query('websiteReview') websiteReview?: WebsiteReviewStatus,
  ) {
    if (status && !Object.values(AgencyStatus).includes(status)) {
      throw new CodedBadRequestException(
        'agency.status.unknown',
        `Unknown agency status: ${status}`,
        { status },
      );
    }
    if (
      websiteReview &&
      !Object.values(WebsiteReviewStatus).includes(websiteReview)
    ) {
      throw new CodedBadRequestException(
        'agency.website_review.unknown_status',
        `Unknown website review status: ${websiteReview}`,
        { status: websiteReview },
      );
    }

    const rows = await this.agencyService.listForReview({
      status,
      websiteReview,
    });
    const items = rows.map(({ agency, channels, account, owner }) =>
      toAgencyReviewItem(agency, channels, account, owner),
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
  async changeStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body(...formPipes) dto: ChangeAgencyStatusDto,
    @CurrentUser() user: UserEntity,
  ) {
    const agency = await this.agencyService.changeStatus(id, dto, user);

    return {
      agency: toAgencyReviewItem(
        agency,
        await this.agencyService.listChannels(id),
        await this.agencyService.findInstagramAccount(id),
        await this.members.findOwner(id),
      ),
    };
  }

  /**
   * One agency for the admin detail page: its review row, the people behind it,
   * and the tour and website-sync overview the agency itself sees.
   */
  @Get(':id')
  async get(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: UserEntity,
  ): Promise<AgencyAdminDetailResponse> {
    const [row] = await this.agencyService.listForReview({ id });
    if (!row) {
      // The same coded 404 `getByIdOrThrow` raises for every other agency read.
      throw new CodedNotFoundException(
        'agency.not_found',
        `Agency ${id} not found`,
        { id },
      );
    }
    const { agency, channels, account, owner } = row;
    const memberships = await this.members.listMembers(id);
    const { tours, websiteSync } = await this.overview.forAgency(agency);

    return {
      agency: toAgencyReviewItem(agency, channels, account, owner),
      ownerAccount: owner ? toManagedAccountResponse(owner) : undefined,
      ownerIsStaff: owner ? await this.accounts.isStaff(owner.id) : false,
      websiteDeclinedAt: agency.websiteDeclinedAt,
      members: memberships.map((membership) =>
        toAgencyMemberResponse(membership, user.id),
      ),
      tours,
      websiteSync,
    };
  }

  /**
   * Correct the manager's name, phone or email. Its own route because it edits
   * a person's *account* — their sign-in identity — not the agency row.
   */
  @Patch(':id/owner')
  async updateOwner(
    @Param('id', ParseIntPipe) id: number,
    @Body(...formPipes) dto: UpdateManagedAccountDto,
    @CurrentUser() user: UserEntity,
  ): Promise<{ owner: ManagedAccountResponse }> {
    const owner = await this.agencyService.updateOwnerContact(id, dto, user);
    return { owner: toManagedAccountResponse(owner) };
  }

  /**
   * Name who owns the agency: hand over an agency staff onboarded under their
   * own account, replace a manager, or give an ownerless agency its first.
   * Changes the *membership*, never an account — the safe counterpart to
   * `PATCH :id/owner`, which edits the manager's sign-in identity.
   */
  @Post(':id/ownership')
  async changeOwner(
    @Param('id', ParseIntPipe) id: number,
    @Body(...formPipes) dto: ChangeAgencyOwnerDto,
    @CurrentUser() user: UserEntity,
  ): Promise<{ owner: ManagedAccountResponse }> {
    const owner = await this.agencyService.changeOwnerByAdmin(id, dto, user);
    return { owner: toManagedAccountResponse(owner) };
  }

  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body(...formPipes) dto: UpdateAgencyDto,
  ) {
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
    @Body(...formPipes) dto: CreateAgencyChannelDto,
    @CurrentUser() user: UserEntity,
  ) {
    return this.agencyService.addChannel(id, dto, user);
  }

  /**
   * Accept or reject one website channel (E4-10). Its own route, and not part
   * of the generic channel `PATCH`, for the same reason `PUT /agencies/me/website`
   * is separate from `PUT /agencies/me`: a decision that must be deliberate
   * cannot be something another request performs as a side effect.
   *
   * Returns the whole review item so the queue updates in place — the row is
   * about to leave the pending filter, and re-fetching to learn that is a
   * flicker the operator would see.
   */
  @Patch('channels/:channelId/review')
  async reviewWebsite(
    @Param('channelId', ParseIntPipe) channelId: number,
    @Body(...formPipes) dto: ReviewWebsiteDto,
    @CurrentUser() user: UserEntity,
  ) {
    const channel = await this.agencyService.reviewWebsiteChannel(
      channelId,
      dto,
      user,
    );
    const agencyId = channel.agency.id;

    return {
      agency: toAgencyReviewItem(
        await this.agencyService.getByIdOrThrow(agencyId),
        await this.agencyService.listChannels(agencyId),
        await this.agencyService.findInstagramAccount(agencyId),
        await this.members.findOwner(agencyId),
      ),
    };
  }

  @Patch('channels/:channelId')
  updateChannel(
    @Param('channelId', ParseIntPipe) channelId: number,
    @Body(...formPipes) dto: UpdateAgencyChannelDto,
  ) {
    return this.agencyService.updateChannel(channelId, dto);
  }

  @Delete('channels/:channelId')
  async removeChannel(@Param('channelId', ParseIntPipe) channelId: number) {
    await this.agencyService.removeChannel(channelId);
    return { success: true };
  }
}
