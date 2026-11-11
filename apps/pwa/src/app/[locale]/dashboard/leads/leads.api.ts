'use client';

import {
  useSwrHelper,
  useSwrMutationHelper,
} from '@/libs/api/api.hook.use-swr-helper';
import {
  fetcher,
  patchFetcher,
  postFetcher,
} from '@/libs/api/api.util.fetcher';
import useSWR from 'swr';
import useSWRMutation from 'swr/mutation';
import {
  AssignLeadPayload,
  CreateLeadPayload,
  LeadDetail,
  LeadFollowUpFilter,
  LeadListResponse,
  LeadOptions,
  LeadOutcomePayload,
  LeadResponsibility,
  LeadStatusFilter,
  NextActionCommandPayload,
  RecordResponsePayload,
  ReopenLeadPayload,
  SetNextActionPayload,
  UpdateLeadPayload,
} from './leads.types';

const LEADS_KEY = '/leads';

export interface LeadFilters {
  q?: string;
  source?: string;
  responsibility?: LeadResponsibility;
  status?: LeadStatusFilter;
  followUp?: LeadFollowUpFilter;
  /** The viewer's zone, which decides where "today" ends. */
  tz?: string;
  /** Grows as the reader asks for more; the server pages from the top. */
  limit?: number;
}

export function useLeads(filters: LeadFilters, enabled = true) {
  const params = new URLSearchParams();
  if (filters.q) params.set('q', filters.q);
  if (filters.source) params.set('source', filters.source);
  if (filters.responsibility && filters.responsibility !== 'all') {
    params.set('responsibility', filters.responsibility);
  }
  if (filters.status) params.set('status', filters.status);
  if (filters.followUp && filters.followUp !== 'all') {
    params.set('followUp', filters.followUp);
    if (filters.tz) params.set('tz', filters.tz);
  }
  if (filters.limit) params.set('limit', String(filters.limit));
  const query = params.toString();

  const swr = useSWR<LeadListResponse>(
    enabled ? `${LEADS_KEY}${query ? `?${query}` : ''}` : null,
    fetcher,
    // Same reason as «تورهای من»: a filter change or "show more" should update
    // the list in place, not blank it for a skeleton.
    { keepPreviousData: true },
  );

  return { ...useSwrHelper(swr), isValidating: swr.isValidating };
}

export function useLeadOptions(enabled = true) {
  return useSwrHelper(
    useSWR<LeadOptions>(enabled ? `${LEADS_KEY}/options` : null, fetcher),
  );
}

export function useLead(id: number | undefined) {
  return useSwrHelper(
    useSWR<LeadDetail>(id ? `${LEADS_KEY}/${id}` : null, fetcher),
  );
}

export function useCreateLead() {
  return useSwrMutationHelper(
    useSWRMutation(LEADS_KEY, postFetcher<CreateLeadPayload, LeadDetail>),
  );
}

export function useUpdateLead(id: number) {
  return useSwrMutationHelper(
    useSWRMutation(
      `${LEADS_KEY}/${id}`,
      patchFetcher<UpdateLeadPayload, LeadDetail>,
    ),
  );
}

export function useRecordLeadResponse(id: number) {
  return useSwrMutationHelper(
    useSWRMutation(
      `${LEADS_KEY}/${id}/responses`,
      postFetcher<RecordResponsePayload, LeadDetail>,
    ),
  );
}

export function useAssignLead(id: number) {
  return useSwrMutationHelper(
    useSWRMutation(
      `${LEADS_KEY}/${id}/assignment`,
      postFetcher<AssignLeadPayload, LeadDetail>,
    ),
  );
}

/** One mutation per follow-up command; each answers with the fresh detail. */
function useLeadCommand<Payload>(id: number, path: string) {
  return useSwrMutationHelper(
    useSWRMutation(
      `${LEADS_KEY}/${id}/${path}`,
      postFetcher<Payload, LeadDetail>,
    ),
  );
}

export function useSetNextAction(id: number) {
  return useLeadCommand<SetNextActionPayload>(id, 'next-action');
}

export function useCompleteNextAction(id: number) {
  return useLeadCommand<NextActionCommandPayload>(id, 'next-action/complete');
}

export function useClearNextAction(id: number) {
  return useLeadCommand<NextActionCommandPayload>(id, 'next-action/clear');
}

export function useCloseLead(id: number) {
  return useLeadCommand<LeadOutcomePayload>(id, 'close');
}

export function useReopenLead(id: number) {
  return useLeadCommand<ReopenLeadPayload>(id, 'reopen');
}

export function useCorrectOutcome(id: number) {
  return useSwrMutationHelper(
    useSWRMutation(
      `${LEADS_KEY}/${id}/outcome`,
      patchFetcher<LeadOutcomePayload, LeadDetail>,
    ),
  );
}
