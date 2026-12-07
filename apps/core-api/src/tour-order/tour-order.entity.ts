import {
  BigIntType,
  Entity,
  Enum,
  Index,
  ManyToOne,
  OneToOne,
  Property,
  Unique,
} from '@mikro-orm/core';
import { AgencyEntity } from 'src/agency/agency.entity';
import { BaseEntity } from 'src/libs/orm/orm.entity.base';
import { PartnerAttributionEntity } from 'src/partner/partner-attribution.entity';
import { PartnerEntity } from 'src/partner/partner.entity';
import { PartnerOfferPolicy } from 'src/partner-offer/partner-offer.constants';
import { PartnerOfferEntity } from 'src/partner-offer/partner-offer.entity';
import { PayableEntity } from 'src/payment/entities/payable.entity';
import { TourDepartureEntity } from 'src/tour/tour-departure.entity';
import { TourVariantEntity } from 'src/tour/tour-variant.entity';
import { TourEntity } from 'src/tour/tour.entity';
import { UserEntity } from 'src/user/user.entity';
import {
  TourOrderDeclineReason,
  TourOrderPath,
  TourOrderRefundReason,
  TourOrderStatus,
  TourOrderTransitionKind,
} from './tour-order.constants';

/**
 * One foreign rate an order's toman amount was converted at, as the provider
 * reported it (docs/engine/tour-variants-and-pricing.md §Mixed-currency prices).
 */
export interface TourOrderExchangeRate {
  currency: string;
  /** Toman for one unit of `currency`. */
  tomanRate: number;
  /** When the provider last updated the rate (ISO 8601). */
  observedAt: string;
}

/**
 * One traveler's booking of one bookable tour (E10-7,
 * docs/engine/partner-sales.md §Bookings).
 *
 * Everything that decides money is a snapshot taken on the server: the price
 * (`amountMinor` + `currencyCode`, set at checkout or by the agency's quote),
 * the cancellation policy from the offer, and the partner attribution resolved
 * once at creation. Nothing recomputes them later, so a changed offer rate or
 * tour price never rewrites an order.
 *
 * `heldSeats` is what this order currently counts against the departure's
 * capacity. It is set inside a transaction that locks the tour row, and
 * returned to zero exactly once when an unpaid order ends.
 */
@Entity()
@Index({ properties: ['agency', 'status', 'created_at'] })
@Index({ properties: ['traveler', 'created_at'] })
@Index({ properties: ['status', 'paymentDeadline'] })
@Index({ properties: ['status', 'finalDecisionDeadline'] })
export class TourOrderEntity extends BaseEntity<
  'status' | 'heldSeats' | 'path'
> {
  /** The human code the traveler and support quote. */
  @Property({ length: 16 })
  @Unique()
  reference: string;

  /** The client's idempotency key; a replay answers with the same order. */
  @Property({ type: 'uuid' })
  @Unique()
  requestKey: string;

  /** Hash of the submitted choice, so a reused key with other content is refused. */
  @Property({ length: 64 })
  fingerprint: string;

  @ManyToOne(() => UserEntity)
  traveler: UserEntity;

  /** From the traveler's verified sign-in account, never typed. */
  @Property({ length: 32 })
  contactPhone: string;

  /** Null only if an admin later deletes the tour; the title keeps it readable. */
  @ManyToOne(() => TourEntity, { nullable: true, deleteRule: 'set null' })
  @Index()
  tour?: TourEntity | null;

  @Property({ nullable: true })
  tourTitle?: string | null;

  /**
   * The date the traveler chose, whose seats this order counts against. Null
   * on a tour without departure rows.
   */
  @ManyToOne(() => TourDepartureEntity, {
    nullable: true,
    deleteRule: 'set null',
  })
  @Index()
  departure?: TourDepartureEntity | null;

  /**
   * The booked dates, copied at creation from the chosen departure (or from a
   * tour without departure rows). A later crawl never changes them.
   */
  @Property({ type: 'timestamp', nullable: true })
  departureDate?: Date | null;

  @Property({ type: 'timestamp', nullable: true })
  returnDate?: Date | null;

  @ManyToOne(() => TourVariantEntity, {
    nullable: true,
    deleteRule: 'set null',
  })
  variant?: TourVariantEntity | null;

  /** The hotel option's name at order time. */
  @Property({ nullable: true })
  variantLabel?: string | null;

  @ManyToOne(() => AgencyEntity)
  agency: AgencyEntity;

  /** The open offer that made the tour bookable; null if the tour was deleted. */
  @ManyToOne(() => PartnerOfferEntity, {
    nullable: true,
    deleteRule: 'set null',
  })
  offer?: PartnerOfferEntity | null;

  @Enum({ items: () => TourOrderPath })
  path: TourOrderPath;

  @Property()
  travelerCount: number;

  @Property({ type: 'text', nullable: true })
  travelerNote?: string | null;

  @Enum({ items: () => TourOrderStatus, default: TourOrderStatus.REQUESTED })
  status: TourOrderStatus = TourOrderStatus.REQUESTED;

  @Property({ default: 0 })
  heldSeats: number = 0;

  @Property({ type: new BigIntType('number'), nullable: true })
  amountMinor?: number | null;

  @Property({ length: 3, nullable: true })
  currencyCode?: string | null;

  // --- listed price snapshot (docs/engine/tour-variants-and-pricing.md
  // §Mixed-currency prices) ---

  /**
   * The price the chosen option (or single-priced tour) listed when the order
   * was placed, on its own basis and in the currencies the agency stated it:
   * "990 USD + 149,900,000 IRT" keeps 990/USD here and the toman part as the
   * add-on. Null when no single price was listed. Never recomputed;
   * {@link amountMinor} is what is paid.
   */
  @Property({ type: new BigIntType('number'), nullable: true })
  listedPriceAmount?: number | null;

  @Property({ length: 3, nullable: true })
  listedPriceCurrency?: string | null;

  @Property({ type: new BigIntType('number'), nullable: true })
  listedPriceAddOnAmount?: number | null;

  @Property({ length: 3, nullable: true })
  listedPriceAddOnCurrency?: string | null;

  /**
   * The foreign rates behind {@link amountMinor}: the ones checkout converted
   * the listed price at, or, on the quote path, the ones current when the
   * agency set the amount (its suggestion was converted at them). Empty or
   * null when the listed price is plain toman.
   */
  @Property({ type: 'json', nullable: true })
  exchangeRates?: TourOrderExchangeRate[] | null;

  /** Checkout deadline on the immediate path; the quote's payment deadline. */
  @Property({ type: 'timestamp', nullable: true })
  paymentDeadline?: Date | null;

  @Enum({ items: () => TourOrderDeclineReason, nullable: true })
  declineReason?: TourOrderDeclineReason | null;

  /** Shown to the traveler with the decline. */
  @Property({ type: 'text', nullable: true })
  declineNote?: string | null;

  @Enum({ items: () => PartnerOfferPolicy })
  cancellationPolicy: PartnerOfferPolicy;

  /** When the traveler accepted {@link cancellationPolicy}; required to order. */
  @Property({ type: 'timestamp' })
  policyAcceptedAt: Date;

  // --- attribution snapshot (docs/engine/partner-sales.md §Attribution) ---

  @ManyToOne(() => PartnerEntity, { nullable: true })
  partner?: PartnerEntity | null;

  /** The winning claim; its `previous` chain is the history behind it. */
  @ManyToOne(() => PartnerAttributionEntity, { nullable: true })
  partnerAttribution?: PartnerAttributionEntity | null;

  @Property({ nullable: true })
  commissionBasisPoints?: number | null;

  // --- transition times ---

  @Property({ type: 'timestamp', nullable: true })
  confirmedAt?: Date | null;

  @Property({ type: 'timestamp', nullable: true })
  declinedAt?: Date | null;

  @Property({ type: 'timestamp', nullable: true })
  canceledAt?: Date | null;

  @Property({ type: 'timestamp', nullable: true })
  expiredAt?: Date | null;

  /** The staff member behind the latest confirm or decline. */
  @ManyToOne(() => UserEntity, { nullable: true })
  decidedBy?: UserEntity | null;

  // --- payment (brief 034, docs/engine/partner-sales.md §Bookings) ---

  /**
   * What the traveler pays, created with the checkout hold or the quote
   * confirm. Only the `tour_order` settlement handler marks the order paid.
   */
  @OneToOne(() => PayableEntity, { nullable: true, owner: true })
  payable?: PayableEntity | null;

  @Property({ type: 'timestamp', nullable: true })
  paidAt?: Date | null;

  /** The applied settlement; the handler is idempotent on it. */
  @Property({ length: 64, nullable: true })
  settlementId?: string | null;

  /** Set when the paid notifications are claimed; null means still due. */
  @Property({ type: 'timestamp', nullable: true })
  paidNotifiedAt?: Date | null;

  /** Immediate path: the agency must confirm the paid booking before this. */
  @Property({ type: 'timestamp', nullable: true })
  finalDecisionDeadline?: Date | null;

  /** The booking is final: the paid quote, or the agency's confirm after payment. */
  @Property({ type: 'timestamp', nullable: true })
  finalConfirmedAt?: Date | null;

  // --- manual refund (v1: an admin transfers and records the reference) ---

  /** Always the settled amount: a full refund, never typed. */
  @Property({ type: new BigIntType('number'), nullable: true })
  refundAmountMinor?: number | null;

  @Enum({ items: () => TourOrderRefundReason, nullable: true })
  refundReason?: TourOrderRefundReason | null;

  @Property({ type: 'timestamp', nullable: true })
  refundRequestedAt?: Date | null;

  @Property({ type: 'timestamp', nullable: true })
  refundedAt?: Date | null;

  @Property({ length: 64, nullable: true })
  refundTransferReference?: string | null;

  @ManyToOne(() => UserEntity, { nullable: true })
  refundedBy?: UserEntity | null;

  @Property({ type: new BigIntType('number'), nullable: true })
  payoutAmountMinor?: number | null;

  @Property({ length: 64, nullable: true })
  payoutTransferReference?: string | null;

  @Property({ type: 'timestamp', nullable: true })
  paidOutAt?: Date | null;

  @ManyToOne(() => UserEntity, { nullable: true })
  paidOutBy?: UserEntity | null;
}

/**
 * An order's typed, append-only history, following the traveler-request
 * transition precedent. `actor` is null for the expiry job.
 */
@Entity()
@Index({ properties: ['agency', 'created_at'] })
export class TourOrderTransitionEntity extends BaseEntity {
  @ManyToOne(() => TourOrderEntity)
  @Index()
  order: TourOrderEntity;

  @ManyToOne(() => AgencyEntity)
  agency: AgencyEntity;

  @Enum({ items: () => TourOrderTransitionKind })
  kind: TourOrderTransitionKind;

  @ManyToOne(() => UserEntity, { nullable: true })
  actor?: UserEntity | null;

  @Enum({ items: () => TourOrderDeclineReason, nullable: true })
  reason?: TourOrderDeclineReason | null;
}
