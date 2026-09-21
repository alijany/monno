import {
  AgencyPermission,
  permissionsForRole,
} from 'src/agency/agency.permissions';
import { AGENCY_PERMISSIONS_KEY } from 'src/agency/decorators/require-agency-permission.decorator';
import { Role } from 'src/roles/roles.constants';
import { EngagementController } from './engagement.controller';

describe('EngagementController authorization', () => {
  it('allows agency reads while every mutation inherits engagement write', () => {
    expect(
      Reflect.getMetadata(AGENCY_PERMISSIONS_KEY, EngagementController),
    ).toEqual([AgencyPermission.ENGAGEMENT_WRITE]);
    expect(
      Reflect.getMetadata(
        AGENCY_PERMISSIONS_KEY,
        EngagementController.prototype.list,
      ),
    ).toEqual([AgencyPermission.AGENCY_READ]);
    expect(
      Reflect.getMetadata(
        AGENCY_PERMISSIONS_KEY,
        EngagementController.prototype.refresh,
      ),
    ).toBeUndefined();
    expect(
      Reflect.getMetadata(
        AGENCY_PERMISSIONS_KEY,
        EngagementController.prototype.reply,
      ),
    ).toBeUndefined();
    expect(
      Reflect.getMetadata(
        AGENCY_PERMISSIONS_KEY,
        EngagementController.prototype.delete,
      ),
    ).toBeUndefined();
  });

  it('grants engagement writes to both agency roles', () => {
    expect(permissionsForRole(Role.AGENCY_OWNER)).toContain(
      AgencyPermission.ENGAGEMENT_WRITE,
    );
    expect(permissionsForRole(Role.AGENCY_MEMBER)).toContain(
      AgencyPermission.ENGAGEMENT_WRITE,
    );
  });
});
