import {
  useSwrHelper,
  useSwrMutationHelper,
} from '@/libs/api/api.hook.use-swr-helper';
import {
  deleteFetcher,
  fetcher,
  patchFetcher,
  postFetcher,
} from '@/libs/api/api.util.fetcher';
import useSWR from 'swr';
import useSWRMutation from 'swr/mutation';
import {
  ProxyDeleteResponse,
  ProxyImportResponse,
  ProxyReconcileReport,
  ProxyUpstreamResponse,
  ProxyUpstreamsResponse,
} from './proxy.types';

/**
 * The upstream list, re-read often enough that the "carrying traffic" pill and
 * the byte counters track reality, but no faster: every read on the server side
 * shells out to the xray binary, and the reconciler only re-samples the
 * balancer once a minute anyway, so a tighter interval would spend processes to
 * re-render the same numbers.
 */
export function useProxyUpstreams() {
  const swr = useSWR<ProxyUpstreamsResponse>('/proxies', fetcher, {
    refreshInterval: 20_000,
  });
  return useSwrHelper(swr);
}

export function useImportProxyUris() {
  const swr = useSWRMutation(
    '/proxies/import',
    postFetcher<{ uris: string }, ProxyImportResponse>,
  );
  return useSwrMutationHelper(swr);
}

export function useSetProxyUpstreamEnabled(id: number) {
  const swr = useSWRMutation(
    `/proxies/${id}`,
    patchFetcher<{ enabled: boolean }, ProxyUpstreamResponse>,
  );
  return useSwrMutationHelper(swr);
}

export function useDeleteProxyUpstream(id: number) {
  const swr = useSWRMutation(`/proxies/${id}`, (url: string) =>
    deleteFetcher<ProxyDeleteResponse>(url),
  );
  return useSwrMutationHelper(swr);
}

/**
 * Push the database's desired set onto the sidecar now.
 *
 * Doubles as the panel's only reachability probe: the report carries `error`
 * when xray could not be reached, which is what separates "no upstreams
 * configured" from "the sidecar is down" on screen.
 */
export function useReconcileProxies() {
  const swr = useSWRMutation(
    '/proxies/reconcile',
    postFetcher<undefined, ProxyReconcileReport>,
  );
  return useSwrMutationHelper(swr);
}
