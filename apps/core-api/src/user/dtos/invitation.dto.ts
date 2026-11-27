import {
  IsEmail,
  IsIn,
  IsOptional,
  IsPhoneNumber,
  IsString,
} from 'class-validator';
import { Role } from 'src/roles/roles.constants';

/**
 * Platform roles only. Agency membership is invited from the agency's own
 * surface (`/agencies/me/members`), where the agency it belongs to is known —
 * a scoped role granted here would have no agency and the database refuses it.
 */
const PLATFORM_ROLES = [Role.ADMIN, Role.USER];

export class InviteUserDto {
  @IsOptional()
  @IsString()
  @IsPhoneNumber(null)
  phone?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsString()
  @IsOptional()
  firstName?: string;

  @IsString()
  @IsOptional()
  lastName?: string;

  @IsIn(PLATFORM_ROLES)
  @IsOptional()
  role?: Role;
}
