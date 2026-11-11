import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { LEAD_SOURCE_LABEL_MAX, LeadCaptureMethod } from '../lead.constants';

const clean = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.normalize('NFC').trim() : value;

/**
 * A report period is `[from, to)` in recorded (server) time. The client turns
 * the viewer's calendar days into these UTC instants, so the boundaries the
 * page shows are exactly the ones the counts used.
 */
export class LeadReportQueryDto {
  @IsISO8601({ strict: true })
  from: string;

  @IsISO8601({ strict: true })
  to: string;

  @IsOptional()
  @IsEnum(LeadCaptureMethod)
  captureMethod?: LeadCaptureMethod;

  /** A staff-typed source label as recorded when the lead was created. */
  @IsOptional()
  @Transform(clean)
  @IsString()
  @MaxLength(LEAD_SOURCE_LABEL_MAX)
  source?: string;
}

export class AdminLeadReportQueryDto extends LeadReportQueryDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  agencyId?: number;
}

// --- responses ---

/**
 * Whether the platform was recording a stream for the whole period.
 * `observedFrom` is the earliest evidence the platform holds for that stream;
 * before it there is no record either way, which is not the same as nothing
 * happening.
 */
export type LeadReportCoverageState = 'complete' | 'partial' | 'unobserved';

export interface LeadReportCoverage {
  observedFrom: Date | null;
  state: LeadReportCoverageState;
}

/** Server-observed request intake and staff decisions recorded in the period. */
export interface LeadReportRequests {
  submitted: number;
  accepted: number;
  rejected: number;
  restored: number;
}

/** Leads created in the period, by how they entered the workspace. */
export interface LeadReportCreations {
  manual: number | null;
  travelerRequest: number | null;
}

/**
 * Staff actions on leads in the period. `responsesRecorded` is the staff
 * member's own report of contact made elsewhere; everything else is a change
 * the server performed.
 */
export interface LeadReportFollowUp {
  responsesRecorded: number;
  leadsWithActivity: number;
  nextActionsCompleted: number;
  nextActionsRescheduled: number;
  nextActionsCleared: number;
  nextActionsCancelled: number;
  closed: number;
  reopened: number;
}

/** Now, not the period: work that is waiting at the moment of the report. */
export interface LeadReportCurrent {
  /** Null when the source filter excludes requests (they carry no label). */
  pendingRequests: number | null;
  openLeads: number;
  unassigned: number;
  unavailableOwner: number;
  overdue: number;
}

export interface LeadReportSourceRow {
  captureMethod: LeadCaptureMethod;
  /** Agency-authored; null when staff recorded no source. */
  label: string | null;
  created: number;
}

export interface LeadReportOutcomeRow {
  /** Agency-authored; null when the close carried no label. */
  label: string | null;
  closes: number;
}

export interface LeadReportAgencyRow {
  agencyId: number;
  agencyName: string;
  requests: LeadReportRequests | null;
  creations: LeadReportCreations | null;
  responsesRecorded: number | null;
  current: LeadReportCurrent;
}

export interface LeadReport {
  from: Date;
  to: Date;
  generatedAt: Date;
  filters: {
    agencyId: number | null;
    captureMethod: LeadCaptureMethod | null;
    source: string | null;
  };
  coverage: { requests: LeadReportCoverage; leads: LeadReportCoverage };
  /** Null when unobserved, or when the filter excludes requests. */
  requests: LeadReportRequests | null;
  /** Null when lead history was not being recorded for any of the period. */
  creations: LeadReportCreations | null;
  followUp: LeadReportFollowUp | null;
  current: LeadReportCurrent;
  /**
   * Agency-authored labels. Only for a single agency: one agency's "phone"
   * and another's are not the same category, so they are never pooled.
   */
  sources: LeadReportSourceRow[] | null;
  outcomes: LeadReportOutcomeRow[] | null;
  /** Source labels this scope has used, for the filter. Single agency only. */
  sourceOptions: string[] | null;
  /** Admin only, across all agencies: one row per agency with any evidence. */
  agencies?: LeadReportAgencyRow[];
}
