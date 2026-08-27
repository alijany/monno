import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AGENCY_CONTEXT_KEY, AgencyContext } from '../agency.context';
import { AgencyStatus } from '../agency.constants';
import { AgencyPermission, isSuspensionSafe } from '../agency.permissions';
import { AGENCY_PERMISSIONS_KEY } from '../decorators/require-agency-permission.decorator';
import { CodedForbiddenException } from 'src/libs/error/error.exception.coded';

/**
 * Suspension is a platform stop, not only a public-listing state
 * (docs/engine/e4-agency-shell.md §2.10): a suspended agency must not write
 * anything, while authentication and read-only access stay available so the
 * state and the recovery path can be explained.
 *
 * The route's own capability list decides, so the rule is stated once and a new
 * write act is covered by declaring it — the same reason
 * {@link AgencyPermissionsGuard} asks for capabilities rather than roles. A
 * route that requires no capability at all (signup, "leave this agency") is not
 * an act performed *for* the agency and is left alone.
 *
 * Deliberately no exemption for the agency's own off switches (withdrawing
 * crawl consent, disconnecting Instagram). While suspended nothing is crawled,
 * published or auto-replied anyway — the stop is already total — so an
 * exemption would buy no additional protection for the agency and would be a
 * second, weaker definition of what suspension means.
 */
@Injectable()
export class AgencySuspensionGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<AgencyPermission[]>(
      AGENCY_PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!required?.length || isSuspensionSafe(required)) return true;

    const request = context.switchToHttp().getRequest();
    const agencyContext: AgencyContext | null | undefined =
      request[AGENCY_CONTEXT_KEY];

    if (agencyContext?.agency.status !== AgencyStatus.SUSPENDED) return true;

    throw new CodedForbiddenException(
      'agency.suspended',
      'Your agency account is suspended, so changes cannot be saved. Contact support to lift the suspension.',
    );
  }
}
