import { Controller, Get, UseGuards } from '@nestjs/common';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { UserEntity } from 'src/user/user.entity';
import { AgencyMemberService } from './agency.member.service';
import {
  AgencyMembershipResponse,
  toAgencyMembershipResponse,
} from './dtos/agency-member.dto';

/**
 * The caller's own agency memberships, by name (E4 §6, "select among multiple
 * agency memberships").
 *
 * `JwtAuthGuard` alone, deliberately **not** `@AgencyScoped()`: that chain runs
 * `AgencyContextGuard`, which asks a caller with two or more memberships to say
 * which agency they mean — so the one endpoint whose job is to list those
 * agencies cannot be behind it without rejecting exactly the caller it exists
 * for. Nothing here is agency-scoped either: it reads the caller's own rows.
 *
 * Registered ahead of the admin controller in the module, so
 * `/agencies/memberships` matches before `/agencies/:id`.
 */
@Controller('agencies/memberships')
@UseGuards(JwtAuthGuard)
export class AgencyMembershipsController {
  constructor(private readonly members: AgencyMemberService) {}

  /**
   * Display labels only — the ids the panel needs for `X-Agency-Id` are already
   * in `/auth/profile`, so this is off the critical path of the first paint.
   *
   * Empty `items` for a user with no membership: that is the ordinary state
   * before signup, not a `404`.
   */
  @Get()
  async list(
    @CurrentUser() user: UserEntity,
  ): Promise<{ items: AgencyMembershipResponse[] }> {
    const memberships = await this.members.listMyMemberships(user.id);

    return { items: memberships.map(toAgencyMembershipResponse) };
  }
}
