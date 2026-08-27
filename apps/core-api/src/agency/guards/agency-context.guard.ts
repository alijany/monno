import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { isAgencyRole } from 'src/roles/roles.constants';
import { InvitationStatus } from 'src/roles/roles.entity';
import { UserEntity } from 'src/user/user.entity';
import { AGENCY_CONTEXT_KEY } from '../agency.context';
import { AgencyService } from '../agency.service';
import { permissionsForRole } from '../agency.permissions';
import {
  CodedBadRequestException,
  CodedNotFoundException,
} from 'src/libs/error/error.exception.coded';

/**
 * Resolves *which* agency the caller is acting for, and as what.
 *
 * The agency comes from the session, never from the request body or a path
 * parameter: agency-facing routes are `/…/me`-shaped and deliberately not
 * addressable by id (E4 §2.1), so a route that forgets a guard fails closed
 * instead of exposing another agency's rows.
 *
 * Runs after `JwtAuthGuard`, which has already loaded the user's role rows —
 * so the memberships are in memory and resolution costs one query for the
 * agency itself.
 */
@Injectable()
export class AgencyContextGuard implements CanActivate {
  constructor(private readonly agencyService: AgencyService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const user: UserEntity | undefined = request.user;

    if (!user) return false;

    const memberships = user.roles
      .getItems()
      .filter(
        (role) =>
          role.agency &&
          isAgencyRole(role.role) &&
          role.invitationStatus === InvitationStatus.ACCEPTED,
      );

    const requestedId = Number(request.headers['x-agency-id']) || undefined;
    const membership = requestedId
      ? memberships.find((role) => role.agency.id === requestedId)
      : memberships.length === 1
      ? memberships[0]
      : undefined;

    // Asking for an agency they are not in is indistinguishable from asking for
    // one that does not exist, and it should stay that way.
    if (requestedId && !membership) {
      throw new CodedNotFoundException('agency.not_found', 'Agency not found.');
    }

    // A member of several who named none: the panel has to say which, and
    // guessing on their behalf would write to whichever we happened to pick.
    if (!membership && memberships.length > 1) {
      throw new CodedBadRequestException(
        'agency.selection_required',
        'Select an agency.',
      );
    }

    request[AGENCY_CONTEXT_KEY] = membership
      ? {
          agency: await this.agencyService.getByIdOrThrow(membership.agency.id),
          role: membership.role,
          permissions: permissionsForRole(membership.role),
        }
      : null;

    return true;
  }
}
