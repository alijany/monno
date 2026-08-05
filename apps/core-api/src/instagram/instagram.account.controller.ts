import { Controller, Delete, Get, UseGuards } from '@nestjs/common';
import { AgencyService } from 'src/agency/agency.service';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { UserEntity } from 'src/user/user.entity';
import {
  InstagramConnectionResponse,
  toInstagramConnectionResponse,
} from './dtos/instagram-account.dto';
import { InstagramAccountService } from './instagram.account.service';

/**
 * The agency's view of its own Instagram connection (E4-1). Scoped to the
 * caller's agency; the token is never part of any response.
 */
@Controller('instagram/account')
@UseGuards(JwtAuthGuard)
export class InstagramAccountController {
  constructor(
    private readonly accountService: InstagramAccountService,
    private readonly agencyService: AgencyService,
  ) {}

  /**
   * Always 200. "No agency yet" and "agency without a connection" are ordinary
   * states of the setup flow, not errors — the panel renders both as steps.
   */
  @Get()
  async get(
    @CurrentUser() user: UserEntity,
  ): Promise<InstagramConnectionResponse> {
    const agency = await this.agencyService.findByOwner(user.id);
    if (!agency) {
      return toInstagramConnectionResponse(null);
    }

    return toInstagramConnectionResponse(
      await this.accountService.findForAgency(agency.id),
    );
  }

  @Delete()
  async disconnect(@CurrentUser() user: UserEntity) {
    const agency = await this.agencyService.getByOwnerOrThrow(user.id);
    await this.accountService.disconnect(agency.id);
    return { disconnected: true };
  }
}
