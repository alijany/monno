import { Type } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
} from 'class-validator';

export class CreateRecipeDto {
  @Type(() => Number)
  @IsInt()
  targetId: number;

  /** The recipe DSL document; deep-validated by zod in the service. */
  @IsObject()
  @IsNotEmpty()
  spec: Record<string, unknown>;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class ListRecipesQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  targetId?: number;
}
