import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsObject, IsOptional, Min } from 'class-validator';
import { CrawlJobStatus } from '../../crawler.constants';

export class CreateCrawlJobDto {
  @IsObject()
  @IsOptional()
  params?: Record<string, any>;
}

export class CrawlJobFilterDto {
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @IsOptional()
  page?: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsOptional()
  limit?: number;

  @Type(() => Number)
  @IsInt()
  @IsOptional()
  targetId?: number;

  @IsEnum(CrawlJobStatus)
  @IsOptional()
  status?: CrawlJobStatus;
}
