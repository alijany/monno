/**
 * Shapes returned by the admin proxy control plane (`/proxies`).
 *
 * The API never returns a proxy URI — it is a credential, and the endpoint
 * projects each row by hand precisely so it cannot leak. Nothing here should
 * ever grow a `uri` field, and no screen can offer to edit one back.
 */

/** The protocols the backend's URI parser can turn into an xray outbound. */
export enum ProxyProtocol {
  VLESS = 'vless',
  SHADOWSOCKS = 'shadowsocks',
  TROJAN = 'trojan',
}

/**
 * One upstream as the operator sees it.
 *
 * `enabled` is desired state; `selected` is what the balancer is using right
 * now. There is deliberately no per-upstream health: the sidecar exposes none,
 * and with `leastPing` one tag being selected says nothing about the rest.
 */
export interface ProxyUpstream {
  id: number;
  tag: string;
  remark: string;
  protocol: ProxyProtocol;
  host: string;
  port: number;
  enabled: boolean;
  selected: boolean;
  lastSelectedAt: string | null;
  uplinkBytes: number;
  downlinkBytes: number;
  statsAt: string | null;
}

export interface ProxyUpstreamsResponse {
  items: ProxyUpstream[];
}

/** One pasted line's verdict, in the order it was submitted. */
export interface ProxyImportResult {
  line: number;
  imported: boolean;
  tag?: string;
  remark?: string;
  error?: string;
}

/**
 * What the sidecar reconciliation did. `error` is the only signal the panel
 * has that xray is unreachable — the list endpoint deliberately still returns
 * the configured rows when the sidecar is down, so an empty list and a dead
 * sidecar would otherwise look identical.
 */
export interface ProxyReconcileReport {
  added: string[];
  removed: string[];
  unchanged: number;
  selected: string[];
  error?: string;
}

export interface ProxyImportResponse {
  results: ProxyImportResult[];
  imported: number;
  failed: number;
  reconcile: ProxyReconcileReport;
}

export interface ProxyUpstreamResponse {
  item: ProxyUpstream;
  reconcile: ProxyReconcileReport;
}

export interface ProxyDeleteResponse {
  success: boolean;
  reconcile: ProxyReconcileReport;
}
