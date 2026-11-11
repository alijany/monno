/** Mirrors `apps/core-api/src/lead/dtos/lead.dto.ts`. */

export type LeadCaptureMethod = 'manual' | 'traveler_request';

export type LeadActivityKind =
  | 'created'
  | 'information_changed'
  | 'response_recorded'
  | 'owner_changed'
  | 'next_action_set'
  | 'next_action_changed'
  | 'next_action_completed'
  | 'next_action_cleared'
  | 'next_action_cancelled'
  | 'closed'
  | 'reopened'
  | 'outcome_corrected';

export type LeadStatus = 'open' | 'closed';

export type LeadStatusFilter = 'open' | 'closed' | 'all';
export const LEAD_STATUS_FILTERS: LeadStatusFilter[] = ['open', 'closed', 'all'];

/** Due views; evaluated by the API in the viewer's own zone. */
export type LeadFollowUpFilter = 'all' | 'due_today' | 'overdue' | 'none';
export const LEAD_FOLLOW_UP_FILTERS: LeadFollowUpFilter[] = [
  'all',
  'due_today',
  'overdue',
  'none',
];

export type LeadResponsibility = 'all' | 'mine' | 'unassigned' | 'unavailable';

export const LEAD_RESPONSIBILITIES: LeadResponsibility[] = [
  'all',
  'mine',
  'unassigned',
  'unavailable',
];

export type LeadInformationField =
  | 'title'
  | 'contactName'
  | 'contactDetails'
  | 'sourceLabel'
  | 'notes'
  | 'entry';

export type LeadInformationOperation =
  | 'set'
  | 'changed'
  | 'cleared'
  | 'added'
  | 'renamed'
  | 'value_changed'
  | 'removed';

export interface LeadPerson {
  userId: number;
  name: string;
  /** False once the person is no longer an accepted member of the agency. */
  available: boolean;
}

export interface LeadNextAction {
  id: string;
  text: string;
  dueAt: string | null;
  /** Due by the end of a chosen day rather than at a time of day. */
  allDay: boolean;
}

export interface LeadSummary {
  id: number;
  title: string;
  status: LeadStatus;
  closedAt: string | null;
  outcomeLabel: string | null;
  nextAction: LeadNextAction | null;
  captureMethod: LeadCaptureMethod;
  sourceLabel: string | null;
  contactName: string | null;
  owner: LeadPerson | null;
  lastActivityAt: string;
  lastActivityKind: LeadActivityKind;
  createdAt: string;
}

export interface LeadInformationChange {
  field: LeadInformationField;
  operation: LeadInformationOperation;
  entryId?: string;
  label?: string;
}

export interface LeadActivity {
  id: number;
  kind: LeadActivityKind;
  evidence: 'staff_action' | 'staff_reported';
  actor: LeadPerson;
  recordedAt: string;
  occurredAt: string | null;
  previousOwner: LeadPerson | null;
  newOwner: LeadPerson | null;
  via: 'explicit' | 'response' | null;
  captureMethod: LeadCaptureMethod | null;
  sourceLabel: string | null;
  changes: LeadInformationChange[];
  actionId: string | null;
  dueAt: string | null;
  allDay: boolean;
  previousDueAt: string | null;
  rescheduled: boolean;
  textChanged: boolean;
  outcomeLabel: string | null;
  hasNote: boolean;
}

export interface LeadEntry {
  id: string;
  label: string;
  value: string;
}

export interface LeadDetail extends LeadSummary {
  /** The traveler request this lead was accepted from, as request context. */
  sourceRequest: {
    id: number;
    tourId: number | null;
    tourTitle: string | null;
    submittedAt: string;
  } | null;
  contactDetails: string | null;
  notes: string | null;
  outcomeNote: string | null;
  entries: LeadEntry[];
  activities: LeadActivity[];
}

export interface LeadListResponse {
  items: LeadSummary[];
  total: number;
}

export interface LeadOptions {
  sourceLabels: string[];
  entryLabels: string[];
  outcomeLabels: string[];
  assignees: LeadPerson[];
}

export interface LeadInformationPayload {
  title: string;
  contactName: string;
  contactDetails: string;
  sourceLabel: string;
  notes: string;
  entries: { id?: string; label: string; value: string }[];
}

/** Every command carries a client key; a retry with it is answered, not repeated. */
export interface LeadCommand {
  requestKey: string;
}

export type CreateLeadPayload = LeadCommand &
  LeadInformationPayload & { ownerUserId?: number };

export type UpdateLeadPayload = LeadCommand & LeadInformationPayload;

export type RecordResponsePayload = LeadCommand & { occurredAt?: string };

export type AssignLeadPayload = LeadCommand & { ownerUserId: number | null };

export type SetNextActionPayload = LeadCommand & {
  /** The action the form was opened on; absent when there was none. */
  actionId?: string;
  text: string;
  dueAt: string | null;
  allDay: boolean;
};

export type NextActionCommandPayload = LeadCommand & { actionId: string };

export type ReopenLeadPayload = LeadCommand;

export type LeadOutcomePayload = LeadCommand & {
  outcomeLabel: string;
  outcomeNote: string;
};

/** Server limits, mirrored for inline validation. */
export const LEAD_LIMITS = {
  title: 160,
  contactName: 120,
  contactDetails: 300,
  sourceLabel: 80,
  notes: 4000,
  entryLabel: 80,
  entryValue: 1000,
  entries: 30,
  nextAction: 300,
  outcomeLabel: 80,
  outcomeNote: 2000,
} as const;

/**
 * Responsibility states worth a chip. An available owner is not a status — it
 * is a name in the row's metadata — so only the two states that ask someone
 * to act carry a tone.
 */
export const RESPONSIBILITY_TONES = {
  unassigned: 'bg-slate-50 text-slate-600 ring-1 ring-slate-200',
  unavailable: 'bg-amber-50 text-amber-700 ring-1 ring-amber-100',
} as const;

/** Follow-up states that ask for attention, plus a closed lead's neutral mark. */
export type LeadWorkState = 'overdue' | 'due_today' | 'closed';

export const WORK_STATE_TONES: Record<LeadWorkState, string> = {
  overdue: 'bg-amber-50 text-amber-700 ring-1 ring-amber-100',
  due_today: 'bg-sky-50 text-sky-700 ring-1 ring-sky-100',
  closed: 'bg-slate-50 text-slate-600 ring-1 ring-slate-200',
};
