import { Injectable, CanActivate, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserEntity } from 'src/user/user.entity';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { Role } from 'src/roles/roles.constants';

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

    const request = context.switchToHttp().getRequest();
    const user: UserEntity = request.user; // Assuming user is attached to request by JWT guard

    return (
      user &&
      user.roles &&
      requiredRoles.some((role) =>
        user.roles.exists((userRole) => userRole.role === role),
      )
    );
  }
}
