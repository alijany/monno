import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class ValidateRecipeDto {
  /** Pages to LLM-label (each one costs a completion). */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  sampleSize?: number;

  /** Fetch budget for the sampling crawl. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(2)
  @Max(500)
  maxUrls?: number;

  /** Ground-truth model override (OpenRouter id). */
  @IsOptional()
  @IsString()
  model?: string;
}
