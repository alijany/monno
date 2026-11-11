/**
 * How a lead entered the workspace — a system fact, kept apart from the
 * staff-typed `sourceLabel` ("Instagram DM", "phone call", "walk-in"), which is
 * recordkeeping and implies no connector. Later capture paths (public traveler
 * requests, Instagram conversations) add their own value here.
 */
export enum LeadCaptureMethod {
  MANUAL = 'manual',
  /** Staff accepted a traveler's request from a public tour page. */
  TRAVELER_REQUEST = 'traveler_request',
}

/**
 * Work tracking, not lead quality: a closed lead is one the agency stopped
 * following up, whatever the reason.
 */
export enum LeadStatus {
  OPEN = 'open',
  CLOSED = 'closed',
}

export enum LeadActivityKind {
  CREATED = 'created',
  INFORMATION_CHANGED = 'information_changed',
  /** A staff member reports a response they performed outside the panel. */
  RESPONSE_RECORDED = 'response_recorded',
  OWNER_CHANGED = 'owner_changed',
  /** A next action now exists where there was none. */
  NEXT_ACTION_SET = 'next_action_set',
  /** The current next action's text or due time changed (same action). */
  NEXT_ACTION_CHANGED = 'next_action_changed',
  NEXT_ACTION_COMPLETED = 'next_action_completed',
  /** Removed without being done — distinct from completion. */
  NEXT_ACTION_CLEARED = 'next_action_cleared',
  /** Removed because the lead was closed. */
  NEXT_ACTION_CANCELLED = 'next_action_cancelled',
  CLOSED = 'closed',
  REOPENED = 'reopened',
  /** The current outcome of a closed lead was corrected; not a new close. */
  OUTCOME_CORRECTED = 'outcome_corrected',
}

/**
 * What the platform actually knows about an activity. A recorded response is
 * the staff member's word about something that happened elsewhere; every other
 * activity is a change the server itself performed.
 */
export enum LeadActivityEvidence {
  STAFF_ACTION = 'staff_action',
  STAFF_REPORTED = 'staff_reported',
}

/** Why responsibility moved: a person chose it, or a first response claimed it. */
export enum LeadOwnerChangeVia {
  EXPLICIT = 'explicit',
  RESPONSE = 'response',
}

export enum LeadStatusFilter {
  OPEN = 'open',
  CLOSED = 'closed',
  ALL = 'all',
}

/**
 * Follow-up views, evaluated at request time in the viewer's time zone.
 * Overdue means the due instant has passed; due today means it falls later
 * today, before the viewer's midnight. Only open leads are ever due.
 */
export enum LeadFollowUpFilter {
  ALL = 'all',
  DUE_TODAY = 'due_today',
  OVERDUE = 'overdue',
  NONE = 'none',
}

export enum LeadResponsibility {
  ALL = 'all',
  MINE = 'mine',
  UNASSIGNED = 'unassigned',
  /** Owned by someone who is no longer an accepted member of the agency. */
  UNAVAILABLE = 'unavailable',
}

/** The lead's own fields an information change can name. */
export enum LeadInformationField {
  TITLE = 'title',
  CONTACT_NAME = 'contactName',
  CONTACT_DETAILS = 'contactDetails',
  SOURCE_LABEL = 'sourceLabel',
  NOTES = 'notes',
  ENTRY = 'entry',
}

export enum LeadInformationOperation {
  SET = 'set',
  CHANGED = 'changed',
  CLEARED = 'cleared',
  ADDED = 'added',
  RENAMED = 'renamed',
  VALUE_CHANGED = 'value_changed',
  REMOVED = 'removed',
}

export const LEAD_TITLE_MAX = 160;
export const LEAD_CONTACT_NAME_MAX = 120;
export const LEAD_CONTACT_DETAILS_MAX = 300;
export const LEAD_SOURCE_LABEL_MAX = 80;
export const LEAD_NOTES_MAX = 4000;
export const LEAD_ENTRY_LABEL_MAX = 80;
export const LEAD_ENTRY_VALUE_MAX = 1000;
export const LEAD_ENTRIES_MAX = 30;
export const LEAD_NEXT_ACTION_MAX = 300;
export const LEAD_OUTCOME_LABEL_MAX = 80;
export const LEAD_OUTCOME_NOTE_MAX = 2000;

/** Where follow-up day boundaries fall when the viewer sends no zone. */
export const LEAD_DEFAULT_TIME_ZONE = 'Asia/Tehran';

export const LEAD_PAGE_SIZE = 30;

/**
 * Clock skew tolerated on a reported response time. A response that "happened"
 * further in the future than this is a typo, not a report.
 */
export const LEAD_RESPONSE_FUTURE_TOLERANCE_MS = 5 * 60 * 1000;
