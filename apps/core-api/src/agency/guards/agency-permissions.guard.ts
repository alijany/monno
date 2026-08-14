import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AGENCY_CONTEXT_KEY, AgencyContext } from '../agency.context';
import { AgencyPermission } from '../agency.permissions';
import { AGENCY_PERMISSIONS_KEY } from '../decorators/require-agency-permission.decorator';

/**
 * Checks the act against the caller's role inside the resolved agency.
 *
 * Reads handler *and* class metadata — the fix `RolesGuard` carries in its own
 * comment, after a class-level requirement that silently did nothing shipped
 * there once.
 */
@Injectable()
export class AgencyPermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<AgencyPermission[]>(
      AGENCY_PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!required?.length) return true;

    const request = context.switchToHttp().getRequest();
    const agencyContext: AgencyContext | null | undefined =
      request[AGENCY_CONTEXT_KEY];

    // Same message the old `getByOwnerOrThrow` threw: from the caller's side,
    // "you have no agency" is what happened, and it is not a permission story.
    if (!agencyContext) {
      throw new NotFoundException('برای این حساب کاربری آژانسی ثبت نشده است.');
    }

    // Every listed permission, not any: a route that needs two capabilities
    // needs both, and "or" is better expressed as two routes.
    const granted = required.every((permission) =>
      agencyContext.permissions.includes(permission),
    );

    if (!granted) {
      throw new ForbiddenException(
        'شما دسترسی لازم برای این کار را در این آژانس ندارید.',
      );
    }

    return true;
  }
}
