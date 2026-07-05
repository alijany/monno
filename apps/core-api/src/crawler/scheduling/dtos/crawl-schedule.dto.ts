import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

/** Create/replace a target's schedule. */
export class UpsertCrawlScheduleDto {
  /** Standard cron expression */
  @IsString()
  cron: string;

  @IsOptional()
  @IsString()
  timezone?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(60_000)
  crawlDelayMs?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(50)
  maxScrolls?: number;

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;
}
