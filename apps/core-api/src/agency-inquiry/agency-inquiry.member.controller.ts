import { Body, Controller, Post, ValidationPipe } from '@nestjs/common';
import { AgencyContext } from 'src/agency/agency.context';
import { CurrentAgencyContext } from 'src/agency/decorators/current-agency.decorator';
import { AgencyScoped } from 'src/agency/decorators/require-agency-permission.decorator';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import { NormalizeNumbersPipe } from 'src/libs/utils/pipe.normalizeNumbers';
import { UserEntity } from 'src/user/user.entity';
import { AgencyInquiryService } from './agency-inquiry.service';
import { CreateSupportInquiryDto } from './dtos/agency-inquiry.dto';

/**
 * The panel's own door into the inquiry inbox (E7-6), separate from the public
 * {@link AgencyInquiryPublicController} for the same reason `/agencies/me` is
 * separate from `/agencies/:id`: here the caller has already proven who they
 * are, so identity is read from the session and cannot be asserted in the body.
 *
 * `@AgencyScoped()` carries **no** permission on purpose. Asking for one would
 * make `AgencyPermissionsGuard` 404 a platform admin or a member who has not
 * created an agency yet, and would put the route behind
 * `AgencySuspensionGuard` — whose own refusal tells the reader to «برای رفع
 * تعلیق با پشتیبانی تماس بگیرید». A support channel a suspended agency cannot
 * reach would make that sentence a dead end.
 *
 * No throttle either: the public door is rate-limited because it is anonymous.
 * This one is authenticated and every row carries the member it came from.
 */
@Controller('agency-inquiries')
@AgencyScoped()
export class AgencyInquiryMemberController {
  constructor(private readonly inquiryService: AgencyInquiryService) {}

  @Post('support')
  async create(
    @Body(
      NormalizeNumbersPipe,
      new ValidationPipe({ transform: true, whitelist: true }),
    )
    dto: CreateSupportInquiryDto,
    @CurrentAgencyContext() context: AgencyContext | null,
    @CurrentUser() user: UserEntity,
  ) {
    // A free-text label of who is asking. With no agency context (platform
    // admin, or a member before onboarding) the person's own name is the
    // truthful answer, so the row is still actionable.
    const contactName = user.name || user.phone || '';
    const inquiry = await this.inquiryService.createSupportInquiry(dto, {
      agencyName: context?.agency.name || contactName,
      contactName,
    });

    return {
      id: inquiry.id,
      status: inquiry.status,
      createdAt: inquiry.created_at,
    };
  }
}
