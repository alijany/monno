import { Entity, Enum, Index, Property, Unique } from '@mikro-orm/core';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import { ProxyProtocol } from './proxy.constants';

/**
 * One circumvention upstream the sidecar may route through.
 *
 * This table is the desired state; xray's runtime outbound set is the observed
 * state, and `ProxyReconcilerService` closes the gap. That split is load-bearing
 * rather than defensive: outbounds added over the API do **not** survive an xray
 * restart (verified 2026-08-29 — after `docker restart`, `lso` listed only the
 * bootstrap tags), so without a row here an upstream is lost the first time the
 * sidecar is recycled.
 *
 * `host`/`port`/`remark` exist so the panel can identify a row without ever
 * seeing the credential; the URI itself lives only in `uriEncrypted` and is
 * never returned by any endpoint.
 */
@Entity()
export class ProxyUpstreamEntity extends BaseEntity {
  /**
   * The xray outbound tag, `proxy-<id>`. Assigned once from the primary key and
   * never reused: a recycled tag could collide with an outbound the sidecar has
   * not finished removing, and traffic would follow the wrong upstream.
   */
  @Property()
  @Unique()
  tag: string;

  /** Operator-facing label, parsed from the URI fragment. Display only. */
  @Property()
  remark: string;

  @Enum({ items: () => ProxyProtocol })
  protocol: ProxyProtocol;

  /** Display only — routing uses the decrypted URI, never these two. */
  @Property()
  host: string;

  @Property()
  port: number;

  /**
   * The original subscription URI, AES-256-GCM (see `TokenCipherService`).
   * A proxy URI carries the upstream's credentials, so it is treated exactly
   * like the Instagram token: never logged, never in an error body, never
   * returned to a client.
   */
  @Property({ type: 'text', hidden: true })
  uriEncrypted: string;

  /** Desired state. `false` means the reconciler removes the tag from xray. */
  @Property({ default: true })
  @Index()
  enabled: boolean = true;

  /**
   * Last time this tag was the balancer's principle target. A liveness *hint*,
   * not health: with `leastPing` only one tag is ever selected, so a null here
   * proves nothing about the others (§3.6 of the brief).
   */
  @Property({ type: 'timestamp', nullable: true })
  lastSelectedAt?: Date;

  /** Last `statsquery` snapshot; cumulative since the sidecar last started. */
  @Property({ type: 'bigint', default: 0 })
  uplinkBytes: number = 0;

  @Property({ type: 'bigint', default: 0 })
  downlinkBytes: number = 0;

  @Property({ type: 'timestamp', nullable: true })
  statsAt?: Date;
}
