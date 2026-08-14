import { Role } from 'src/roles/roles.constants';
import { AgencyEntity } from './agency.entity';
import { AgencyPermission } from './agency.permissions';

/**
 * Who the caller is acting as, for this request. Attached by
 * `AgencyContextGuard` and read by `AgencyPermissionsGuard` and
 * `@CurrentAgency()`.
 */
export interface AgencyContext {
  agency: AgencyEntity;
  role: Role;
  permissions: readonly AgencyPermission[];
}

/**
 * The request property the guard writes and the decorators read. Null means
 * "authenticated, but not a member of any agency" — an ordinary state during
 * onboarding, not an error.
 */
export const AGENCY_CONTEXT_KEY = 'agencyContext';

export interface RequestWithAgencyContext {
  [AGENCY_CONTEXT_KEY]?: AgencyContext | null;
}
