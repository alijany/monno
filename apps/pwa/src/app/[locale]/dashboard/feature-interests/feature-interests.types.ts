import type { AgencyStatus } from '../agency/agency.types';
import type {
  FeatureInterestState,
  FeatureKey,
  FeaturePilot,
  FeatureRequest,
} from '../features/features.types';

export type FeatureFollowUp = 'new' | 'contacted' | 'closed';

export const FEATURE_FOLLOW_UPS: FeatureFollowUp[] = [
  'new',
  'contacted',
  'closed',
];

export interface AdminFeatureInterest extends FeatureRequest {
  id: number;
  feature: FeatureKey;
  agency: { id: number; name: string; status: AgencyStatus };
  createdBy: string | null;
  followUpStatus: FeatureFollowUp;
  adminNote: string | null;
  followUpChangedAt: string | null;
  followUpChangedBy: string | null;
}

export interface AdminFeatureInterestList {
  items: AdminFeatureInterest[];
  total: number;
  limit: number;
  offset: number;
}

export interface FeatureInterestFilters {
  feature: FeatureKey | '';
  agency: string;
  interest: FeatureInterestState | '';
  pilot: FeaturePilot | '';
  followUp: FeatureFollowUp | '';
}

export const EMPTY_FEATURE_INTEREST_FILTERS: FeatureInterestFilters = {
  feature: '',
  agency: '',
  interest: '',
  pilot: '',
  followUp: '',
};

export interface UpdateFeatureFollowUpPayload {
  followUpStatus: FeatureFollowUp;
  adminNote?: string;
}

type NonActiveStatus = Exclude<AgencyStatus, 'active'>;

export interface FeatureInterestCohortCounts {
  requested: number;
  pilot: Record<FeaturePilot, number>;
  followUp: Record<FeatureFollowUp, number>;
  withProblem: number;
  withWorkload: number;
  withdrawn: number;
}

export interface FeatureInterestSummary {
  agencies: Record<AgencyStatus, number>;
  features: {
    feature: FeatureKey;
    active: FeatureInterestCohortCounts;
    nonActive: Record<NonActiveStatus, number>;
  }[];
  overall: {
    activeRequested: number;
    activePilotInterested: number;
    nonActive: Record<NonActiveStatus, number>;
  };
  generatedAt: string;
}

export const followUpTone: Record<FeatureFollowUp, string> = {
  new: 'bg-amber-50 text-amber-700 ring-amber-100',
  contacted: 'bg-sky-50 text-sky-700 ring-sky-100',
  closed: 'bg-slate-50 text-slate-600 ring-slate-200',
};

export const interestTone: Record<FeatureInterestState, string> = {
  interested: 'bg-emerald-50 text-emerald-700 ring-emerald-100',
  withdrawn: 'bg-slate-50 text-slate-600 ring-slate-200',
};
