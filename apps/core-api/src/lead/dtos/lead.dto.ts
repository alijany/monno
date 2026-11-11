import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsTimeZone,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  LEAD_CONTACT_DETAILS_MAX,
  LEAD_CONTACT_NAME_MAX,
  LEAD_ENTRIES_MAX,
  LEAD_ENTRY_LABEL_MAX,
  LEAD_ENTRY_VALUE_MAX,
  LEAD_NEXT_ACTION_MAX,
  LEAD_NOTES_MAX,
  LEAD_OUTCOME_LABEL_MAX,
  LEAD_OUTCOME_NOTE_MAX,
  LEAD_SOURCE_LABEL_MAX,
  LEAD_TITLE_MAX,
  LeadActivityEvidence,
  LeadActivityKind,
  LeadCaptureMethod,
  LeadFollowUpFilter,
  LeadOwnerChangeVia,
  LeadResponsibility,
  LeadStatus,
  LeadStatusFilter,
} from '../lead.constants';
import type { LeadInformationChange } from '../lead-activity.entity';

/** Trim, and fold Unicode variants so «کیش» typed two ways is one label. */
const clean = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.normalize('NFC').trim() : value;

export class LeadEntryDto {
  /** Present for an existing entry; absent for one added in this edit. */
  @IsOptional()
  @IsUUID()
  id?: string;

  @Transform(clean)
  @IsString()
  @IsNotEmpty()
  @MaxLength(LEAD_ENTRY_LABEL_MAX)
  label: string;

  @Transform(clean)
  @IsString()
  @MaxLength(LEAD_ENTRY_VALUE_MAX)
  value: string;
}

/**
 * Every command carries a client-generated key. A retry with the same key
 * returns the result of the first attempt instead of repeating it.
 */
abstract class LeadCommandDto {
  @IsUUID()
  requestKey: string;
}

export class CreateLeadDto extends LeadCommandDto {
  @Transform(clean)
  @IsString()
  @IsNotEmpty()
  @MaxLength(LEAD_TITLE_MAX)
  title: string;

  @Transform(clean)
  @IsOptional()
  @IsString()
  @MaxLength(LEAD_CONTACT_NAME_MAX)
  contactName?: string;

  @Transform(clean)
  @IsOptional()
  @IsString()
  @MaxLength(LEAD_CONTACT_DETAILS_MAX)
  contactDetails?: string;

  @Transform(clean)
  @IsOptional()
  @IsString()
  @MaxLength(LEAD_SOURCE_LABEL_MAX)
  sourceLabel?: string;

  @Transform(clean)
  @IsOptional()
  @IsString()
  @MaxLength(LEAD_NOTES_MAX)
  notes?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(LEAD_ENTRIES_MAX)
  @ValidateNested({ each: true })
  @Type(() => LeadEntryDto)
  entries?: LeadEntryDto[];

  /** Optional explicit assignment at capture; absent means unassigned. */
  @IsOptional()
  @IsInt()
  @Min(1)
  ownerUserId?: number;
}

/**
 * Omitted fields are kept; an empty string clears an optional field. `entries`,
 * when sent, is the complete list: entries with an `id` keep their identity,
 * entries without one are added, and missing ids are removed.
 */
export class UpdateLeadDto extends LeadCommandDto {
  @Transform(clean)
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(LEAD_TITLE_MAX)
  title?: string;

  @Transform(clean)
  @IsOptional()
  @IsString()
  @MaxLength(LEAD_CONTACT_NAME_MAX)
  contactName?: string;

  @Transform(clean)
  @IsOptional()
  @IsString()
  @MaxLength(LEAD_CONTACT_DETAILS_MAX)
  contactDetails?: string;

  @Transform(clean)
  @IsOptional()
  @IsString()
  @MaxLength(LEAD_SOURCE_LABEL_MAX)
  sourceLabel?: string;

  @Transform(clean)
  @IsOptional()
  @IsString()
  @MaxLength(LEAD_NOTES_MAX)
  notes?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(LEAD_ENTRIES_MAX)
  @ValidateNested({ each: true })
  @Type(() => LeadEntryDto)
  entries?: LeadEntryDto[];
}

export class RecordLeadResponseDto extends LeadCommandDto {
  /** When the staff member says it happened; recording time is the server's. */
  @IsOptional()
  @IsISO8601({ strict: true })
  occurredAt?: string;
}

export class AssignLeadDto extends LeadCommandDto {
  /** `null` explicitly clears responsibility. */
  @ValidateIf((dto: AssignLeadDto) => dto.ownerUserId !== null)
  @IsInt()
  @Min(1)
  ownerUserId: number | null;
}

/**
 * Set the lead's next action, or edit the current one. `actionId` names the
 * action the form was opened on: absent means "there was none", and a
 * mismatch with the current action is refused instead of overwriting it.
 */
export class SetNextActionDto extends LeadCommandDto {
  @IsOptional()
  @IsUUID()
  actionId?: string;

  /** Always required: a date with nothing to do is not an action. */
  @Transform(clean)
  @IsString()
  @IsNotEmpty()
  @MaxLength(LEAD_NEXT_ACTION_MAX)
  text: string;

  /** `null` or absent: an undated action. */
  @IsOptional()
  @IsISO8601({ strict: true })
  dueAt?: string | null;

  /** The due time is the end of the chosen day rather than a time of day. */
  @IsOptional()
  @IsBoolean()
  allDay?: boolean;
}

/** Complete or clear exactly the action the reader was looking at. */
export class NextActionCommandDto extends LeadCommandDto {
  @IsUUID()
  actionId: string;
}

/** Close with an optional outcome in the agency's own words; also a correction. */
export class LeadOutcomeDto extends LeadCommandDto {
  @Transform(clean)
  @IsOptional()
  @IsString()
  @MaxLength(LEAD_OUTCOME_LABEL_MAX)
  outcomeLabel?: string;

  @Transform(clean)
  @IsOptional()
  @IsString()
  @MaxLength(LEAD_OUTCOME_NOTE_MAX)
  outcomeNote?: string;
}

export class ReopenLeadDto extends LeadCommandDto {}

export class LeadListQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  q?: string;

  @IsOptional()
  @IsString()
  @MaxLength(LEAD_SOURCE_LABEL_MAX)
  source?: string;

  @IsOptional()
  @IsEnum(LeadResponsibility)
  responsibility?: LeadResponsibility;

  @IsOptional()
  @IsEnum(LeadStatusFilter)
  status?: LeadStatusFilter;

  @IsOptional()
  @IsEnum(LeadFollowUpFilter)
  followUp?: LeadFollowUpFilter;

  /** The viewer's IANA zone; it decides where "today" ends. */
  @IsOptional()
  @IsTimeZone()
  tz?: string;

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

export interface LeadPerson {
  userId: number;
  name: string;
  /** False once the person is no longer an accepted member of the agency. */
  available: boolean;
}

export interface LeadNextAction {
  id: string;
  text: string;
  dueAt: Date | null;
  allDay: boolean;
}

export interface LeadSummary {
  id: number;
  title: string;
  status: LeadStatus;
  closedAt: Date | null;
  outcomeLabel: string | null;
  nextAction: LeadNextAction | null;
  captureMethod: LeadCaptureMethod;
  sourceLabel: string | null;
  contactName: string | null;
  owner: LeadPerson | null;
  lastActivityAt: Date;
  lastActivityKind: LeadActivityKind;
  createdAt: Date;
}

export interface LeadActivityItem {
  id: number;
  kind: LeadActivityKind;
  evidence: LeadActivityEvidence;
  actor: LeadPerson;
  recordedAt: Date;
  occurredAt: Date | null;
  previousOwner: LeadPerson | null;
  newOwner: LeadPerson | null;
  via: LeadOwnerChangeVia | null;
  captureMethod: LeadCaptureMethod | null;
  sourceLabel: string | null;
  changes: LeadInformationChange[];
  /** Next-action events: which action, and its schedule then. */
  actionId: string | null;
  dueAt: string | null;
  allDay: boolean;
  previousDueAt: string | null;
  rescheduled: boolean;
  textChanged: boolean;
  /** Close and correction events: the outcome label then, and whether a note existed. */
  outcomeLabel: string | null;
  hasNote: boolean;
}

export interface LeadDetail extends LeadSummary {
  /**
   * The traveler request this lead was accepted from, as request context. The
   * tour is factual submission evidence, re-read through the scoped tour read.
   */
  sourceRequest: {
    id: number;
    tourId: number | null;
    tourTitle: string | null;
    submittedAt: Date;
  } | null;
  contactDetails: string | null;
  notes: string | null;
  outcomeNote: string | null;
  entries: { id: string; label: string; value: string }[];
  activities: LeadActivityItem[];
}

export interface LeadListResponse {
  items: LeadSummary[];
  total: number;
}

export interface LeadOptionsResponse {
  /** Labels this agency already used, for reuse — never another agency's. */
  sourceLabels: string[];
  entryLabels: string[];
  outcomeLabels: string[];
  /** Accepted members, the only people a lead can be newly assigned to. */
  assignees: LeadPerson[];
}
