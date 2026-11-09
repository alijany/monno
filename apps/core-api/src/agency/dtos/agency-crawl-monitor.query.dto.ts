import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { TourChangeKind } from 'src/tour/tour.constants';
import { AgencyCrawlSummaryRow, bucketOf } from './agency-crawl-monitor.dto';

/** The health values a request may filter by — the verdict set, exactly. */
export const AGENCY_CRAWL_HEALTH_FILTERS = [
  'attention',
  'running',
  'healthy',
  'never_run',
  'failed',
  'warning',
] as const;

export type AgencyCrawlHealthFilter =
  (typeof AGENCY_CRAWL_HEALTH_FILTERS)[number];

/**
 * `attention` is the filter the summary counts advertise: failed, warning or
 * overdue. It is a filter value here and not an `AgencyCrawlHealth`,
 * which stays the single honest verdict per agency. `failed` and `warning`
 * select that verdict; the other values select the same bucket the count
 * beside them reports, so a filter never shows a row its count left out.
 */
export function matchesHealthFilter(
  row: Pick<AgencyCrawlSummaryRow, 'health' | 'coverage'>,
  filter: AgencyCrawlHealthFilter | undefined,
): boolean {
  if (!filter) return true;
  if (filter === 'failed' || filter === 'warning') return row.health === filter;
  return bucketOf(row) === filter;
}

export class AgencyCrawlMonitorFilterDto {
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @IsOptional()
  page?: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  @IsOptional()
  limit?: number;

  /** Matches the agency name or the website host, case-insensitively. */
  @IsString()
  @MaxLength(120)
  @IsOptional()
  search?: string;

  @IsIn([...AGENCY_CRAWL_HEALTH_FILTERS])
  @IsOptional()
  health?: AgencyCrawlHealthFilter;
}

/** Paging for one agency's run timeline. Defaults live in the service. */
export class AgencyCrawlRunHistoryDto {
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @IsOptional()
  page?: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  @IsOptional()
  limit?: number;
}

/**
 * Filters for one agency's tour-change list.
 *
 * `kind` is the event set exactly — the operator asks "what did this crawl
 * remove?", not "what state is this tour in", and those are different
 * questions with different answers.
 */
export class AgencyTourChangeFilterDto {
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @IsOptional()
  page?: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  @IsOptional()
  limit?: number;

  @IsIn(Object.values(TourChangeKind))
  @IsOptional()
  kind?: TourChangeKind;

  /** Matches the tour title or its source URL, case-insensitively. */
  @IsString()
  @MaxLength(120)
  @IsOptional()
  search?: string;
}
