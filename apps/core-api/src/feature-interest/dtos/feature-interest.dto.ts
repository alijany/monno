import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { AgencyStatus } from 'src/agency/agency.constants';
import { UserEntity } from 'src/user/user.entity';
import {
  FEATURE_INTEREST_ADMIN_NOTE_MAX,
  FEATURE_INTEREST_PROBLEM_MAX,
  FEATURE_INTEREST_WORKLOAD_MAX,
  FeatureInterestFollowUp,
  FeatureInterestKey,
  FeatureInterestPilot,
  FeatureInterestState,
} from '../feature-interest.constants';
import { AgencyFeatureInterestEntity } from '../feature-interest.entity';

const clean = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.normalize('NFC').trim() : value;

/**
 * What a member says about one feature. Agency, actor and feature come from
 * the request, never from here. For the optional fields, omission keeps the
 * current value and an empty string clears it, so "withdraw" does not wipe
 * what the agency had written.
 */
export class UpsertFeatureInterestDto {
  @IsEnum(FeatureInterestState)
  interest: FeatureInterestState;

  @Transform(clean)
  @IsOptional()
  @IsString()
  @MaxLength(FEATURE_INTEREST_PROBLEM_MAX)
  problem?: string;

  @Transform(clean)
  @IsOptional()
  @IsString()
  @MaxLength(FEATURE_INTEREST_WORKLOAD_MAX)
  workload?: string;

  @IsOptional()
  @IsEnum(FeatureInterestPilot)
  pilot?: FeatureInterestPilot;
}

export class UpdateFeatureInterestFollowUpDto {
  @IsEnum(FeatureInterestFollowUp)
  followUpStatus: FeatureInterestFollowUp;

  /** Empty clears the working note; omission preserves it. */
  @Transform(clean)
  @IsOptional()
  @IsString()
  @MaxLength(FEATURE_INTEREST_ADMIN_NOTE_MAX)
  adminNote?: string;
}

export class FeatureInterestListQueryDto {
  @IsOptional()
  @IsEnum(FeatureInterestKey)
  feature?: FeatureInterestKey;

  /** Agency name, matched as a case-insensitive substring. */
  @Transform(clean)
  @IsOptional()
  @IsString()
  @MaxLength(120)
  agency?: string;

  @IsOptional()
  @IsEnum(FeatureInterestState)
  interest?: FeatureInterestState;

  @IsOptional()
  @IsEnum(FeatureInterestPilot)
  pilot?: FeatureInterestPilot;

  @IsOptional()
  @IsEnum(FeatureInterestFollowUp)
  followUp?: FeatureInterestFollowUp;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Type(() => Number)
  offset?: number;
}

// --- responses ---

/** What the agency sees: its own request, without platform follow-up. */
export interface MemberFeatureInterest {
  interest: FeatureInterestState;
  problem: string | null;
  workload: string | null;
  pilot: FeatureInterestPilot;
  createdAt: Date;
  changedAt: Date;
  changedBy: string | null;
}

export interface MemberFeatureInterestResponse {
  items: {
    feature: FeatureInterestKey;
    request: MemberFeatureInterest | null;
  }[];
}

export interface AdminFeatureInterestItem extends MemberFeatureInterest {
  id: number;
  feature: FeatureInterestKey;
  agency: { id: number; name: string; status: AgencyStatus };
  createdBy: string | null;
  followUpStatus: FeatureInterestFollowUp;
  adminNote: string | null;
  followUpChangedAt: Date | null;
  followUpChangedBy: string | null;
}

export interface AdminFeatureInterestListResponse {
  items: AdminFeatureInterestItem[];
  total: number;
  limit: number;
  offset: number;
}

/** Counts for one feature within the active-agency cohort. */
export interface FeatureInterestCohortCounts {
  /** Distinct agencies currently expressing interest. */
  requested: number;
  pilot: Record<FeatureInterestPilot, number>;
  followUp: Record<FeatureInterestFollowUp, number>;
  /** Requests that supplied problem / workload text; the rest is unreported. */
  withProblem: number;
  withWorkload: number;
  withdrawn: number;
}

export interface FeatureInterestSummary {
  /** Current agencies by status: `active` is the denominator. */
  agencies: Record<AgencyStatus, number>;
  features: {
    feature: FeatureInterestKey;
    active: FeatureInterestCohortCounts;
    /** Current requests from agencies that are not active, kept apart. */
    nonActive: Record<Exclude<AgencyStatus, AgencyStatus.ACTIVE>, number>;
  }[];
  /** Distinct agencies across all features — not the sum of the rows above. */
  overall: {
    activeRequested: number;
    activePilotInterested: number;
    nonActive: Record<Exclude<AgencyStatus, AgencyStatus.ACTIVE>, number>;
  };
  generatedAt: Date;
}

const personName = (user?: UserEntity | null) =>
  user ? user.name || user.phone || null : null;

export function toMemberFeatureInterest(
  row: AgencyFeatureInterestEntity,
): MemberFeatureInterest {
  return {
    interest: row.interest,
    problem: row.problem ?? null,
    workload: row.workload ?? null,
    pilot: row.pilot,
    createdAt: row.created_at,
    changedAt: row.memberChangedAt,
    changedBy: personName(row.updatedBy),
  };
}

export function toAdminFeatureInterest(
  row: AgencyFeatureInterestEntity,
): AdminFeatureInterestItem {
  return {
    ...toMemberFeatureInterest(row),
    id: row.id,
    feature: row.feature,
    agency: {
      id: row.agency.id,
      name: row.agency.name,
      status: row.agency.status,
    },
    createdBy: personName(row.createdBy),
    followUpStatus: row.followUpStatus,
    adminNote: row.adminNote ?? null,
    followUpChangedAt: row.followUpChangedAt ?? null,
    followUpChangedBy: personName(row.followUpChangedBy),
  };
}
