import { Transform, Type } from 'class-transformer';
import {
  IsEmail,
  IsInt,
  IsOptional,
  IsPhoneNumber,
  IsString,
  Length,
  ValidateIf,
} from 'class-validator';
import { UserEntity } from 'src/user/user.entity';

/** An emptied optional field means "not provided", never "invalid". */
const emptyToUndefined = Transform(({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value,
);

const trim = Transform(({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value,
);

/**
 * The account staff name as the manager of something they are creating (an
 * agency, a sales partner): an existing account picked by `userId`, **or** a
 * person named by phone or email — found if they already have an account,
 * otherwise created unclaimed. The either/or is enforced in
 * `ManagedAccountService.resolve`.
 */
export class ManagedAccountDto {
  @IsInt()
  @Type(() => Number)
  @IsOptional()
  userId?: number;

  @IsOptional()
  @emptyToUndefined
  @IsString()
  @IsPhoneNumber(null)
  phone?: string;

  @IsOptional()
  @emptyToUndefined
  @IsEmail()
  email?: string;

  @IsOptional()
  @emptyToUndefined
  @IsString()
  @Length(1, 100)
  firstName?: string;

  @IsOptional()
  @emptyToUndefined
  @IsString()
  @Length(1, 100)
  lastName?: string;
}

/**
 * Staff correcting a manager's details. Each field is optional — omitted keeps
 * the stored value — and an empty string clears it. Clearing both sign-in
 * identities is refused by the service: that account could never sign in.
 */
export class UpdateManagedAccountDto {
  @IsOptional()
  @trim
  @IsString()
  @Length(0, 100)
  firstName?: string;

  @IsOptional()
  @trim
  @IsString()
  @Length(0, 100)
  lastName?: string;

  @IsOptional()
  @trim
  @IsString()
  @ValidateIf((dto: UpdateManagedAccountDto) => !!dto.phone)
  @IsPhoneNumber(null)
  phone?: string;

  @IsOptional()
  @trim
  @IsString()
  @ValidateIf((dto: UpdateManagedAccountDto) => !!dto.email)
  @IsEmail()
  email?: string;
}

/** A manager's account as an admin edit form reads it back. */
export interface ManagedAccountResponse {
  id: number;
  firstName?: string;
  lastName?: string;
  phone?: string;
  email?: string;
}

export function toManagedAccountResponse(
  user: UserEntity,
): ManagedAccountResponse {
  return {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    phone: user.phone,
    email: user.email,
  };
}
