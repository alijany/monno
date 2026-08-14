import { applyDecorators, SetMetadata, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { AgencyPermission } from '../agency.permissions';
import { AgencyContextGuard } from '../guards/agency-context.guard';
import { AgencyPermissionsGuard } from '../guards/agency-permissions.guard';

export const AGENCY_PERMISSIONS_KEY = 'agency_permissions';

/**
 * What this route lets a member do. Requires all listed permissions.
 *
 * Use on handlers inside a controller already declared `@AgencyScoped()`; the
 * guards themselves come from that decorator.
 */
export const RequireAgencyPermission = (...permissions: AgencyPermission[]) =>
  SetMetadata(AGENCY_PERMISSIONS_KEY, permissions);

/**
 * The whole chain in one decorator, so it cannot be half-applied: authenticate,
 * resolve the caller's agency, then check the route's permission.
 *
 * Declared once at class level; each handler adds its own
 * `@RequireAgencyPermission(...)`, which overrides the class-level default.
 */
export const AgencyScoped = (...permissions: AgencyPermission[]) =>
  applyDecorators(
    UseGuards(JwtAuthGuard, AgencyContextGuard, AgencyPermissionsGuard),
    SetMetadata(AGENCY_PERMISSIONS_KEY, permissions),
  );
