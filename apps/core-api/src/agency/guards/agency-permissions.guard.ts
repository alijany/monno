import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AGENCY_CONTEXT_KEY, AgencyContext } from '../agency.context';
import { AgencyPermission } from '../agency.permissions';
import { AGENCY_PERMISSIONS_KEY } from '../decorators/require-agency-permission.decorator';
import {
  CodedForbiddenException,
  CodedNotFoundException,
} from 'src/libs/error/error.exception.coded';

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
      throw new CodedNotFoundException(
        'agency.membership.none',
        'No agency is registered for this account.',
      );
    }

    // Every listed permission, not any: a route that needs two capabilities
    // needs both, and "or" is better expressed as two routes.
    const granted = required.every((permission) =>
      agencyContext.permissions.includes(permission),
    );

    if (!granted) {
      throw new CodedForbiddenException(
        'agency.permission.denied',
        'You do not have the permission needed for this action in this agency.',
      );
    }

    return true;
  }
}
