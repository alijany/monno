/** Mirrors `apps/core-api/src/lead/dtos/lead-report.dto.ts`. */

import { LeadCaptureMethod } from './leads.types';

export type LeadReportCoverageState = 'complete' | 'partial' | 'unobserved';

export interface LeadReportCoverage {
  observedFrom: string | null;
  state: LeadReportCoverageState;
}

export interface LeadReportRequests {
  submitted: number;
  accepted: number;
  rejected: number;
  restored: number;
}

export interface LeadReportCreations {
  manual: number | null;
  travelerRequest: number | null;
}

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

export interface LeadReportCurrent {
  pendingRequests: number | null;
  openLeads: number;
  unassigned: number;
  unavailableOwner: number;
  overdue: number;
}

export interface LeadReportSourceRow {
  captureMethod: LeadCaptureMethod;
  label: string | null;
  created: number;
}

export interface LeadReportOutcomeRow {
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
  from: string;
  to: string;
  generatedAt: string;
  filters: {
    agencyId: number | null;
    captureMethod: LeadCaptureMethod | null;
    source: string | null;
  };
  coverage: { requests: LeadReportCoverage; leads: LeadReportCoverage };
  requests: LeadReportRequests | null;
  creations: LeadReportCreations | null;
  followUp: LeadReportFollowUp | null;
  current: LeadReportCurrent;
  sources: LeadReportSourceRow[] | null;
  outcomes: LeadReportOutcomeRow[] | null;
  sourceOptions: string[] | null;
  agencies?: LeadReportAgencyRow[];
}

/** Calendar-day presets, counted back from today in the viewer's zone. */
export type LeadReportPeriod = '7' | '30' | '90' | 'custom';
export const LEAD_REPORT_PRESETS: Exclude<LeadReportPeriod, 'custom'>[] = [
  '7',
  '30',
  '90',
];

export interface LeadReportRange {
  /** Inclusive start instant. */
  from: Date;
  /** Exclusive end instant: the start of the day after the last one shown. */
  to: Date;
}

export interface LeadReportParams extends LeadReportRange {
  captureMethod?: LeadCaptureMethod;
  source?: string;
  agencyId?: number;
}
