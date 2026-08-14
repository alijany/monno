import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { isAgencyRole, Role } from 'src/roles/roles.constants';
import { InvitationStatus } from 'src/roles/roles.entity';
import { UserEntity } from 'src/user/user.entity';
import { ROLES_KEY } from '../decorators/roles.decorator';

/**
 * Platform roles only — is this caller staff?
 *
 * Agency roles live in the same table but are *scoped*, and this guard has no
 * idea which agency a request is about. Answering them here would grant the
 * owner of any agency access to every agency's route, so scoped roles are
 * refused outright: `AgencyPermissionsGuard` is the one that knows the scope.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    // Handler *and* class: most controllers here declare `@Roles(Role.ADMIN)`
    // once at class level. Reading only the handler silently ignored those and
    // let any authenticated user through — harmless while every account was an
    // admin's, live the moment agencies got their own accounts (E4-1).
    const requiredRoles = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!requiredRoles) {
      return true; // If no roles are required, allow access
    }

    // A programming error, not a permission failure: fail loudly at the first
    // request rather than granting cross-agency access that reads fine in review.
    if (requiredRoles.some(isAgencyRole)) {
      throw new Error(
        '@Roles() is for platform roles. Use @RequireAgencyPermission() for agency-scoped access.',
      );
    }

    const request = context.switchToHttp().getRequest();
    const user: UserEntity = request.user; // Assuming user is attached to request by JWT guard

    return (
      user &&
      user.roles &&
      user.roles.exists(
        (userRole) =>
          // `agency` is what separates a platform role from a membership row.
          !userRole.agency &&
          requiredRoles.includes(userRole.role) &&
          // An invitation that was never accepted is not a role yet.
          userRole.invitationStatus === InvitationStatus.ACCEPTED,
      )
    );
  }
}
