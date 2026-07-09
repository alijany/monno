import { IsEnum, IsOptional } from 'class-validator';
import { AiUsageType } from '../ai.constants';

export class UsageQueryDto {
  @IsOptional()
  @IsEnum(AiUsageType)
  type?: AiUsageType;
}
