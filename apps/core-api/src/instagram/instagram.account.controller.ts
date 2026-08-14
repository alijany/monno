import { Controller, Delete, Get } from '@nestjs/common';
import { AgencyEntity } from 'src/agency/agency.entity';
import { AgencyPermission } from 'src/agency/agency.permissions';
import { CurrentAgency } from 'src/agency/decorators/current-agency.decorator';
import {
  AgencyScoped,
  RequireAgencyPermission,
} from 'src/agency/decorators/require-agency-permission.decorator';
import {
  InstagramConnectionResponse,
  toInstagramConnectionResponse,
} from './dtos/instagram-account.dto';
import { InstagramAccountService } from './instagram.account.service';

/**
 * The agency's view of its own Instagram connection (E4-1). Scoped to the
 * caller's agency; the token is never part of any response.
 *
 * Connecting and disconnecting change what the agency *is* to Meta, so they sit
 * on the owner's side of the line — reading the state does not.
 */
@Controller('instagram/account')
@AgencyScoped(AgencyPermission.INSTAGRAM_CONNECT)
export class InstagramAccountController {
  constructor(private readonly accountService: InstagramAccountService) {}

  /**
   * Always 200. "No agency yet" and "agency without a connection" are ordinary
   * states of the setup flow, not errors — the panel renders both as steps.
   */
  @Get()
  @RequireAgencyPermission()
  async get(
    @CurrentAgency({ optional: true }) agency: AgencyEntity | null,
  ): Promise<InstagramConnectionResponse> {
    if (!agency) {
      return toInstagramConnectionResponse(null);
    }

    return toInstagramConnectionResponse(
      await this.accountService.findForAgency(agency.id),
    );
  }

  @Delete()
  async disconnect(@CurrentAgency() agency: AgencyEntity) {
    await this.accountService.disconnect(agency.id);
    return { disconnected: true };
  }
}
