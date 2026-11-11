'use client';

import { useSwrHelper } from '@/libs/api/api.hook.use-swr-helper';
import { fetcher } from '@/libs/api/api.util.fetcher';
import useSWR from 'swr';
import { LeadReport, LeadReportParams } from './leads.report.types';

function query(params: LeadReportParams) {
  const search = new URLSearchParams({
    from: params.from.toISOString(),
    to: params.to.toISOString(),
  });
  if (params.captureMethod) search.set('captureMethod', params.captureMethod);
  if (params.source) search.set('source', params.source);
  if (params.agencyId) search.set('agencyId', String(params.agencyId));
  return search.toString();
}

/** The agency's own report; the agency is the caller's, never a parameter. */
export function useLeadReport(params: LeadReportParams, enabled = true) {
  const swr = useSWR<LeadReport>(
    enabled ? `/lead-reports?${query(params)}` : null,
    fetcher,
    { keepPreviousData: true },
  );
  return { ...useSwrHelper(swr), isValidating: swr.isValidating };
}

/** Platform staff: the same aggregate across agencies, or for one. */
export function useAdminLeadReport(params: LeadReportParams) {
  const swr = useSWR<LeadReport>(
    `/admin/lead-reports?${query(params)}`,
    fetcher,
    { keepPreviousData: true },
  );
  return { ...useSwrHelper(swr), isValidating: swr.isValidating };
}
