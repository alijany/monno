import {
  Entity,
  Enum,
  Index,
  ManyToOne,
  Property,
  Unique,
} from '@mikro-orm/core';
import { AgencyChannelEntity } from 'src/agency/agency-channel.entity';
import { AgencyEntity } from 'src/agency/agency.entity';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import {
  InstagramAccountStatus,
  InstagramGrantSource,
  InstagramSubscriptionCheckStatus,
  InstagramTokenCheckStatus,
} from './instagram.constants';

/**
 * An agency's connected Instagram business account (E4-1 / E2-M1).
 *
 * ⚠️ Every platform id here is a **string**, never a number. Instagram ids
 * exceed Number.MAX_SAFE_INTEGER and silently round through JSON.parse — a real
 * `...364131` was observed arriving as `...364132` (docs/e2-state.md, gotchas).
 * A numeric column would corrupt them on the way in and collide idempotency
 * keys later.
 */
@Entity()
export class InstagramAccountEntity extends BaseEntity {
  @ManyToOne(() => AgencyEntity)
  @Index()
  agency: AgencyEntity;

  /**
   * The consent record for this channel: the OAuth grant itself
   * (docs/engine/e2-engagement-agent.md §4). Nullable only so a connection is
   * never lost if the channel row is cleaned up admin-side.
   */
  @ManyToOne(() => AgencyChannelEntity, { nullable: true })
  channel?: AgencyChannelEntity;

  /** Stable Instagram user id — the identity everything else keys off. */
  @Property()
  @Unique()
  igUserId: string;

  /** App-scoped id returned by `/me`; kept for cross-referencing webhook payloads. */
  @Property({ nullable: true })
  appScopedId?: string;

  @Property()
  username: string;

  @Property({ nullable: true })
  accountType?: string;

  /**
   * Long-lived token, AES-256-GCM (see TokenCipherService). Never logged, never
   * returned by any endpoint. Nulled on disconnect — we keep the row for the
   * audit trail, not the credential.
   */
  @Property({ type: 'text', nullable: true, hidden: true })
  accessTokenEncrypted?: string;

  /** ~60 days out at connect time; drives the reconnect warning in the panel. */
  @Property({ type: 'timestamp', nullable: true })
  tokenExpiresAt?: Date;

  @Enum({ items: () => InstagramTokenCheckStatus, nullable: true })
  tokenCheckStatus?: InstagramTokenCheckStatus;

  @Property({ type: 'timestamp', nullable: true })
  tokenCheckedAt?: Date;

  @Property({ type: 'array', nullable: true })
  scopes?: string[];

  /** Present only when `scopes` came from explicit OAuth token grant evidence. */
  @Enum({ items: () => InstagramGrantSource, nullable: true })
  grantSource?: InstagramGrantSource;

  @Property({ type: 'timestamp', nullable: true })
  grantsVerifiedAt?: Date;

  /** Account webhook fields confirmed by a successful `subscribed_apps` read-back. */
  @Property({ type: 'array', nullable: true })
  subscribedFields?: string[];

  @Enum({ items: () => InstagramSubscriptionCheckStatus, nullable: true })
  subscriptionCheckStatus?: InstagramSubscriptionCheckStatus;

  /** Time of the latest read-back attempt, successful or unavailable. */
  @Property({ type: 'timestamp', nullable: true })
  subscriptionCheckedAt?: Date;

  @Enum({ items: () => InstagramAccountStatus })
  status: InstagramAccountStatus = InstagramAccountStatus.CONNECTED;

  @Property({ type: 'timestamp', nullable: true })
  connectedAt?: Date;

  @Property({ type: 'timestamp', nullable: true })
  disconnectedAt?: Date;
}
