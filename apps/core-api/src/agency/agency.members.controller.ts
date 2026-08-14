import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import { NormalizeNumbersPipe } from 'src/libs/utils/pipe.normalizeNumbers';
import { UserEntity } from 'src/user/user.entity';
import { AgencyEntity } from './agency.entity';
import { AgencyMemberService } from './agency.member.service';
import { AgencyPermission } from './agency.permissions';
import { CurrentAgency } from './decorators/current-agency.decorator';
import {
  AgencyScoped,
  RequireAgencyPermission,
} from './decorators/require-agency-permission.decorator';
import {
  AgencyMemberResponse,
  InviteAgencyMemberDto,
  toAgencyMemberResponse,
} from './dtos/agency-member.dto';

/**
 * The agency's own team (E4 §6, "team members / invites").
 *
 * Agency-scoped like every other `/…/me` surface: the agency comes from the
 * caller's membership, and every member id is looked up inside it — so another
 * agency's membership id reads as "not found" rather than being reachable.
 *
 * Registered ahead of the admin controller in the module, so
 * `/agencies/me/members` matches before `/agencies/:id`.
 */
@Controller('agencies/me/members')
@AgencyScoped(AgencyPermission.MEMBER_READ)
@UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
export class AgencyMembersController {
  constructor(private readonly members: AgencyMemberService) {}

  /** Everyone attached to the agency, invitations included. */
  @Get()
  async list(
    @CurrentAgency() agency: AgencyEntity,
    @CurrentUser() user: UserEntity,
  ): Promise<{ items: AgencyMemberResponse[]; total: number }> {
    const memberships = await this.members.listMembers(agency.id);
    const items = memberships.map((membership) =>
      toAgencyMemberResponse(membership, user.id),
    );

    return { items, total: items.length };
  }

  /**
   * Invite by phone number, because that is what an account here is keyed on.
   * The invitation is accepted at the invitee's next OTP login — no separate
   * signup, no link to lose.
   */
  @Post()
  @RequireAgencyPermission(AgencyPermission.MEMBER_MANAGE)
  async invite(
    @CurrentAgency() agency: AgencyEntity,
    @CurrentUser() user: UserEntity,
    @Body(NormalizeNumbersPipe) dto: InviteAgencyMemberDto,
  ): Promise<{ member: AgencyMemberResponse }> {
    const membership = await this.members.invite(agency, dto, user);
    return { member: toAgencyMemberResponse(membership, user.id) };
  }

  /**
   * Hand the agency over. Its own route rather than a role change, because it
   * is the one act that takes something away from the caller — and a `PATCH`
   * that can quietly do that is exactly the shape E4 avoids elsewhere.
   */
  @Post(':id/ownership')
  @RequireAgencyPermission(AgencyPermission.MEMBER_MANAGE)
  async transferOwnership(
    @CurrentAgency() agency: AgencyEntity,
    @CurrentUser() user: UserEntity,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<{ member: AgencyMemberResponse }> {
    const membership = await this.members.transferOwnership(agency, id, user);
    return { member: toAgencyMemberResponse(membership, user.id) };
  }

  /** Leave the agency yourself. Ahead of `:id` so "me" is never parsed as one. */
  @Delete('me')
  @RequireAgencyPermission()
  async leave(
    @CurrentAgency() agency: AgencyEntity,
    @CurrentUser() user: UserEntity,
  ): Promise<{ success: true }> {
    await this.members.leave(agency, user.id);
    return { success: true };
  }

  @Delete(':id')
  @RequireAgencyPermission(AgencyPermission.MEMBER_MANAGE)
  async remove(
    @CurrentAgency() agency: AgencyEntity,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<{ success: true }> {
    await this.members.remove(agency, id);
    return { success: true };
  }
}
