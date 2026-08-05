import {
  Body,
  Controller,
  Get,
  Post,
  Put,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { NormalizeNumbersPipe } from 'src/libs/utils/pipe.normalizeNumbers';
import { UserEntity } from 'src/user/user.entity';
import { AgencyChannelType } from './agency.constants';
import { AgencyService } from './agency.service';
import {
  MyAgencyResponse,
  toMyAgencyResponse,
  UpsertMyAgencyDto,
} from './dtos/agency-me.dto';

/**
 * The agency's own account surface (E4-1) — scoped to the caller's agency,
 * never addressable by id. Separate from the admin {@link AgencyController} for
 * the same reason the public tour controller is separate: an agency-facing
 * endpoint must be incapable of reaching another agency's row or our internal
 * fields, and that is easier to guarantee with a different door than with
 * conditional guards on the same one.
 *
 * Registered ahead of the admin controller in the module so `/agencies/me`
 * is matched before `/agencies/:id`.
 */
@Controller('agencies/me')
@UseGuards(JwtAuthGuard)
@UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
export class AgencyMeController {
  constructor(private readonly agencyService: AgencyService) {}

  /**
   * `{ agency: null }` (not 404) before signup: "no agency yet" is a normal
   * state of the setup flow, and an envelope keeps the response shape stable
   * whether or not one exists.
   */
  @Get()
  async get(
    @CurrentUser() user: UserEntity,
  ): Promise<{ agency: MyAgencyResponse | null }> {
    const agency = await this.agencyService.findByOwner(user.id);

    return {
      agency: agency
        ? toMyAgencyResponse(agency, await this.instagramHandle(agency.id))
        : null,
    };
  }

  @Post()
  async create(
    @CurrentUser() user: UserEntity,
    @Body(NormalizeNumbersPipe) dto: UpsertMyAgencyDto,
  ): Promise<{ agency: MyAgencyResponse }> {
    const agency = await this.agencyService.createForOwner(user.id, dto);
    return { agency: toMyAgencyResponse(agency) };
  }

  @Put()
  async update(
    @CurrentUser() user: UserEntity,
    @Body(NormalizeNumbersPipe) dto: UpsertMyAgencyDto,
  ): Promise<{ agency: MyAgencyResponse }> {
    const agency = await this.agencyService.updateForOwner(user.id, dto);

    return {
      agency: toMyAgencyResponse(agency, await this.instagramHandle(agency.id)),
    };
  }

  private async instagramHandle(agencyId: number): Promise<string | undefined> {
    const channel = await this.agencyService.findChannel(
      agencyId,
      AgencyChannelType.INSTAGRAM,
    );
    return channel?.address;
  }
}
