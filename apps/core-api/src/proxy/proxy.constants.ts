/**
 * The tag prefix the sidecar's balancer `selector` and the observatory's
 * `subjectSelector` both match (`docker/xray/config.template.json`). An
 * outbound only joins the pool because its tag starts with this, which is why
 * adding one needs no routing change at all.
 */
export const PROXY_TAG_PREFIX = 'proxy-';

/** `proxy-<row id>` — assigned once from the primary key and never reused. */
export const proxyTagFor = (id: number): string => `${PROXY_TAG_PREFIX}${id}`;

/** The protocols `ProxyUriParser` can turn into an xray outbound. */
export enum ProxyProtocol {
  VLESS = 'vless',
  SHADOWSOCKS = 'shadowsocks',
  TROJAN = 'trojan',
}

/** The balancer tag managed outbounds are selected through. */
export const PROXY_BALANCER_TAG = 'upstreams';

/** How often the reconciler re-asserts the database's desired set on xray. */
export const PROXY_RECONCILE_INTERVAL_MS = 60_000;
