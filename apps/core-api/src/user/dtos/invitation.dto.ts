import { IsIn, IsOptional, IsString } from 'class-validator';
import { Role } from 'src/roles/roles.constants';

/**
 * Platform roles only. Agency membership is invited from the agency's own
 * surface (`/agencies/me/members`), where the agency it belongs to is known —
 * a scoped role granted here would have no agency and the database refuses it.
 */
const PLATFORM_ROLES = [Role.ADMIN, Role.USER];

export class InviteUserDto {
  @IsString()
  phone: string;

  @IsString()
  @IsOptional()
  firstName?: string;

  @IsString()
  @IsOptional()
  lastName?: string;

  @IsIn(PLATFORM_ROLES, { message: 'نقش انتخاب‌شده معتبر نیست.' })
  @IsOptional()
  role?: Role;
}
