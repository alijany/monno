import { AgencyPermission } from 'src/agency/agency.permissions';
import { AGENCY_PERMISSIONS_KEY } from 'src/agency/decorators/require-agency-permission.decorator';
import { InstagramAccountController } from './instagram.account.controller';

describe('InstagramAccountController repair authorization', () => {
  it('keeps reads open to members but inherits owner-only connect permission for repair', () => {
    expect(
      Reflect.getMetadata(AGENCY_PERMISSIONS_KEY, InstagramAccountController),
    ).toEqual([AgencyPermission.INSTAGRAM_CONNECT]);
    expect(
      Reflect.getMetadata(
        AGENCY_PERMISSIONS_KEY,
        InstagramAccountController.prototype.get,
      ),
    ).toEqual([]);
    expect(
      Reflect.getMetadata(
        AGENCY_PERMISSIONS_KEY,
        InstagramAccountController.prototype.repair,
      ),
    ).toBeUndefined();
  });

  it('resolves the account from the guarded agency rather than request input', async () => {
    const account = { id: 2 };
    const accounts = { findForAgency: jest.fn().mockResolvedValue(account) };
    const capabilities = { repair: jest.fn().mockResolvedValue(account) };
    const controller = new InstagramAccountController(
      accounts as never,
      capabilities as never,
      {
        instagram: true,
        assertInstagram: jest.fn(),
        isEligibleInstagramPlan: () => true,
      } as never,
    );

    await controller.repair({ id: 9 } as never);

    expect(accounts.findForAgency).toHaveBeenCalledWith(9);
    expect(capabilities.repair).toHaveBeenCalledWith(account);
  });
});
