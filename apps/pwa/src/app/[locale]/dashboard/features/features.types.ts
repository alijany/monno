export type FeatureKey =
  | 'scheduled_publishing'
  | 'manual_instagram_inbox'
  | 'comment_to_dm';

export const FEATURE_KEYS: FeatureKey[] = [
  'scheduled_publishing',
  'manual_instagram_inbox',
  'comment_to_dm',
];

export type FeatureInterestState = 'interested' | 'withdrawn';
export type FeaturePilot = 'unspecified' | 'interested' | 'not_now';

export const FEATURE_PILOTS: FeaturePilot[] = [
  'unspecified',
  'interested',
  'not_now',
];

/** Mirrors the API's bounds so a too-long answer is caught before submit. */
export const FEATURE_PROBLEM_MAX = 1000;
export const FEATURE_WORKLOAD_MAX = 500;

/** The agency's own request — never the platform's follow-up. */
export interface FeatureRequest {
  interest: FeatureInterestState;
  problem: string | null;
  workload: string | null;
  pilot: FeaturePilot;
  createdAt: string;
  changedAt: string;
  changedBy: string | null;
}

export interface FeatureInterestResponse {
  items: { feature: FeatureKey; request: FeatureRequest | null }[];
}

export interface UpsertFeatureInterestPayload {
  interest: FeatureInterestState;
  problem?: string;
  workload?: string;
  pilot?: FeaturePilot;
}

export type FeatureRequestStatus = 'none' | FeatureInterestState;

export const featureRequestTone: Record<FeatureRequestStatus, string> = {
  none: 'bg-slate-50 text-slate-600 ring-slate-200',
  interested: 'bg-emerald-50 text-emerald-700 ring-emerald-100',
  withdrawn: 'bg-slate-50 text-slate-600 ring-slate-200',
};
