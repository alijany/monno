import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { AGENCY_CONTEXT_KEY, AgencyContext } from '../agency.context';
import { CodedNotFoundException } from 'src/libs/error/error.exception.coded';

/**
 * The agency the caller is acting for, resolved by `AgencyContextGuard`.
 *
 * Throws the same message the old `getByOwnerOrThrow` did when there is none.
 * Pass `{ optional: true }` on the read routes that answer 200 with an empty
 * envelope — "no agency yet" is an ordinary point in onboarding there, not an
 * error (`/agencies/me`, the tour list and the planner board all do this).
 */
export const CurrentAgency = createParamDecorator(
  (options: { optional?: boolean } | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    const context: AgencyContext | null | undefined =
      request[AGENCY_CONTEXT_KEY];

    if (!context) {
      if (options?.optional) return null;
      throw new CodedNotFoundException(
        'agency.membership.none',
        'No agency is registered for this account.',
      );
    }

    return context.agency;
  },
);

/** The caller's role and permissions, for handlers that report them back. */
export const CurrentAgencyContext = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AgencyContext | null => {
    const request = ctx.switchToHttp().getRequest();
    return request[AGENCY_CONTEXT_KEY] ?? null;
  },
);
