import {
  FilterQuery,
  LockMode,
  QueryOrder,
  UniqueConstraintViolationException,
} from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomInt } from 'node:crypto';
import { AgencyEntity } from 'src/agency/agency.entity';
import { AgencyNotifier } from 'src/agency/agency.notifier';
import {
  PriceParts,
  RateQuote,
  RateTable,
  TomanPrice,
  isTomanOnly,
  toToman,
} from 'src/exchange-rate/exchange-rate.convert';
import { ExchangeRateService } from 'src/exchange-rate/exchange-rate.service';
import {
  CodedBadRequestException,
  CodedConflictException,
  CodedNotFoundException,
} from 'src/libs/error/error.exception.coded';
import { validationExceptionFactory } from 'src/libs/error/error.pipe.validation';
import { resolveLocale } from 'src/libs/i18n/i18n.constants';
import { SmsContent, SmsTemplate } from 'src/libs/i18n/i18n.templates.sms';
import { NotificationEvent } from 'src/notification/notification.constants';
import { UserResolverService } from 'src/notification/services/user-resolver.service';
import { PartnerAttributionEntity } from 'src/partner/partner-attribution.entity';
import { PartnerAttributionService } from 'src/partner/partner-attribution.service';
import { PartnerEntity } from 'src/partner/partner.entity';
import { PartnerOfferStatus } from 'src/partner-offer/partner-offer.constants';
import { PartnerOfferEntity } from 'src/partner-offer/partner-offer.entity';
import { PayableEntity } from 'src/payment/entities/payable.entity';
import { PayableService } from 'src/payment/payable.service';
import {
  PAYABLE_DESCRIPTION_MAX,
  PayableStatus,
} from 'src/payment/payment.constants';
import type { PayableSettledEvent } from 'src/payment/payment.types';
import { PaymentProviderRegistry } from 'src/payment/providers/payment-provider.registry';
import {
  TourCapacityStatus,
  TourPriceBasis,
  TourSourceStatus,
} from 'src/tour/tour.constants';
import { TourDepartureEntity } from 'src/tour/tour-departure.entity';
import { TourVariantEntity } from 'src/tour/tour-variant.entity';
import { TourEntity } from 'src/tour/tour.entity';
import {
  departurePriceParts,
  effectivePriceBasis,
  hasPriceRange,
  tourPriceParts,
  variantPriceParts,
} from 'src/tour/tour.price';
import { bookableDepartures } from 'src/tour/tour.departure';
import { publicVisibilityWhere, startOfToday } from 'src/tour/tour.visibility';
import { UserEntity } from 'src/user/user.entity';
import {
  AgencyTourOrderDetail,
  AgencyTourOrderListQueryDto,
  AgencyTourOrderListResponse,
  AgencyTourOrderSummary,
  ConfirmTourOrderDto,
  CreateTourOrderDto,
  DeclineTourOrderDto,
  PartnerTourOrder,
  PartnerTourOrderListResponse,
  RecordTourOrderPayoutDto,
  RecordTourOrderRefundDto,
  TourOrderPayment,
  TourOrderPayout,
  TourOrderPayoutListQueryDto,
  TourOrderPayoutListResponse,
  TourOrderPageQueryDto,
  TourOrderPayoutQueueItem,
  TourOrderRefundListQueryDto,
  TourOrderRefundListResponse,
  TourOrderRefundQueueItem,
  TourOrderListQueryDto,
  TourOrderListedPrice,
  TourOrderPreview,
  TourOrderPreviewQueryDto,
  TourOrderPricing,
  TourOrderTour,
  TravelerTourOrder,
  TravelerTourOrderListResponse,
} from './dtos/tour-order.dto';
import {
  AgencyTourOrderView,
  CHECKOUT_HOLD_MINUTES,
  EXPIRING_STATUSES,
  FINAL_DECISION_HOURS,
  remainingSeats,
  TOUR_ORDER_CURRENCY,
  TOUR_ORDER_PAGE_SIZE,
  TOUR_ORDER_PAYABLE_PURPOSE,
  TOUR_ORDER_PAYMENT_METHODS,
  TOUR_ORDER_REFERENCE_ALPHABET,
  TOUR_ORDER_REFERENCE_LENGTH,
  TOUR_ORDER_REFERENCE_PATTERN,
  TOUR_ORDER_REFERENCE_PREFIX,
  TourOrderDeclineReason,
  TourOrderPath,
  TourOrderRefundReason,
  TourOrderStatus,
  TourOrderTransitionKind,
  TRAVELER_CANCELABLE_STATUSES,
} from './tour-order.constants';
import {
  TourOrderEntity,
  TourOrderExchangeRate,
  TourOrderTransitionEntity,
} from './tour-order.entity';
import { partnerCommission } from './tour-order.commission';
import { heldSeatsForDeparture, heldSeatsForTour } from './tour-order.seats';

const payoutDue: FilterQuery<TourOrderEntity> = {
  status: TourOrderStatus.PAID,
  finalConfirmedAt: { $ne: null },
  paidOutAt: null,
};
const payoutRecorded: FilterQuery<TourOrderEntity> = {
  paidOutAt: { $ne: null },
};
const payoutPopulate = ['tour', 'agency', 'partner', 'paidOutBy'] as const;

/** Orders the expiry job ends per tick; the rest follow on the next one. */
const EXPIRY_BATCH = 100;

export function newOrderReference(): string {
  let code = '';
  for (let i = 0; i < TOUR_ORDER_REFERENCE_LENGTH; i++) {
    code +=
      TOUR_ORDER_REFERENCE_ALPHABET[
        randomInt(TOUR_ORDER_REFERENCE_ALPHABET.length)
      ];
  }
  return `${TOUR_ORDER_REFERENCE_PREFIX}${code}`;
}

/** Everything a replay must match to count as the same order. */
export function orderFingerprint(
  travelerId: number,
  dto: Pick<
    CreateTourOrderDto,
    'tourId' | 'variantId' | 'departureId' | 'travelerCount' | 'travelerNote'
  >,
): string {
  return createHash('sha256')
    .update(
      JSON.stringify([
        travelerId,
        dto.tourId,
        dto.variantId ?? null,
        dto.travelerCount,
        dto.travelerNote || null,
        // Appended only when sent, so stored fingerprints still replay.
        ...(dto.departureId ? [dto.departureId] : []),
      ]),
    )
    .digest('hex');
}

const personName = (user?: UserEntity | null) =>
  user ? user.name || user.phone || null : null;

/**
 * The price a booking is placed against: the chosen option's; without options
 * the chosen departure's own stated price, else a single-priced tour's. A tour
 * whose price is a range lists no one price. With options a departure price is
 * display-only.
 */
function listedParts(
  tour: TourEntity,
  variant: TourVariantEntity | null,
  departure: TourDepartureEntity | null | undefined,
): PriceParts | null {
  let parts: PriceParts;
  if (variant) {
    parts = variantPriceParts(variant);
  } else if (departure?.priceAmount != null) {
    parts = departurePriceParts(departure);
  } else if (hasPriceRange(tour)) {
    return null;
  } else {
    parts = tourPriceParts(tour);
  }
  return parts.amount == null ? null : parts;
}

/** The order's listed-price snapshot as price parts. */
function orderListedParts(order: TourOrderEntity): PriceParts | null {
  if (order.listedPriceAmount == null || !order.listedPriceCurrency) {
    return null;
  }
  return {
    amount: order.listedPriceAmount,
    currency: order.listedPriceCurrency,
    addOnAmount: order.listedPriceAddOnAmount,
    addOnCurrency: order.listedPriceAddOnCurrency,
  };
}

function toListedPrice(parts: PriceParts | null): TourOrderListedPrice | null {
  if (parts?.amount == null || !parts.currency) return null;
  return {
    amount: parts.amount,
    currency: parts.currency,
    addOnAmount: parts.addOnAmount ?? null,
    addOnCurrency:
      parts.addOnAmount != null ? parts.addOnCurrency ?? null : null,
  };
}

function toOrderRate(quote: RateQuote): TourOrderExchangeRate {
  return {
    currency: quote.currency,
    tomanRate: quote.toman,
    observedAt: quote.observedAt.toISOString(),
  };
}

function toOrderPricing(order: TourOrderEntity): TourOrderPricing {
  return {
    listedPrice: toListedPrice(orderListedParts(order)),
    exchangeRates: order.exchangeRates ?? [],
  };
}

/** What a bookable tour offers this party, decided only on the server. */
interface BookingTerms {
  tour: TourEntity;
  offer: PartnerOfferEntity;
  variant: TourVariantEntity | null;
  departure: TourDepartureEntity | null;
  /** Entered seats for the chosen date, or the tour's without departures. */
  seatCapacity: number | null;
  path: TourOrderPath;
  /** Immediate path only. */
  amountMinor: number | null;
  /** The price the chosen option (or single-priced tour) lists, as stated. */
  listed: PriceParts | null;
  /** Immediate path only: the foreign rates `amountMinor` was converted at. */
  rates: RateQuote[];
}

/**
 * Tour bookings (E10-7, docs/engine/partner-sales.md §Bookings): checkout
 * holds and agency quotes, the agency's confirm/decline, the traveler's
 * cancel, and expiry.
 *
 * Seat accounting has one rule: every write of `heldSeats` that can raise the
 * total, and every capacity change, first takes the tour row's write lock, so
 * the remaining-seat check and the hold it grants are one decision. Releases
 * only lower the total and are guarded by the order's own status under its
 * row lock, so a seat is returned exactly once.
 */
@Injectable()
export class TourOrderService implements OnModuleInit {
  private readonly logger = new Logger(TourOrderService.name);

  constructor(
    private readonly em: EntityManager,
    private readonly attributions: PartnerAttributionService,
    private readonly notifier: AgencyNotifier,
    private readonly config: ConfigService,
    private readonly payables: PayableService,
    private readonly providers: PaymentProviderRegistry,
    private readonly users: UserResolverService,
    private readonly exchangeRates: ExchangeRateService,
  ) {}

  onModuleInit() {
    this.payables.registerPayableHandler(
      TOUR_ORDER_PAYABLE_PURPOSE,
      (event, em) => this.applySettlement(event, em as EntityManager),
    );
  }

  // --- traveler ---

  async preview(query: TourOrderPreviewQueryDto): Promise<TourOrderPreview> {
    const em = this.em.fork();
    const terms = await this.terms(em, query);
    const remaining = remainingSeats(
      terms.seatCapacity,
      terms.departure
        ? await heldSeatsForDeparture(em, terms.departure.id)
        : await heldSeatsForTour(em, terms.tour.id),
    );
    return {
      path: terms.path,
      amountMinor: terms.amountMinor,
      currencyCode: terms.amountMinor == null ? null : TOUR_ORDER_CURRENCY,
      listedPrice: toListedPrice(terms.listed),
      exchangeRates: terms.rates.map(toOrderRate),
      remainingSeats: remaining,
      seatsSufficient: remaining == null || remaining >= query.travelerCount,
      checkoutHoldMinutes: CHECKOUT_HOLD_MINUTES,
      cancellationPolicy: terms.offer.cancellationPolicy,
      agencyName: terms.tour.agency.name,
    };
  }

  /**
   * Place an order. A replay of the same `requestKey` by the same traveler
   * answers with that order, before eligibility, so a lost response for a
   * tour that has since closed still finds its order.
   */
  async create(
    traveler: UserEntity,
    dto: CreateTourOrderDto,
    attributionKey: string | undefined,
  ): Promise<TravelerTourOrder> {
    const em = this.em.fork();
    const fingerprint = orderFingerprint(traveler.id, dto);

    const prior = await this.byRequestKey(dto.requestKey);
    if (prior) return this.replay(prior, traveler, fingerprint);

    if (!traveler.phone) {
      throw new CodedBadRequestException(
        'tour_order.phone_required',
        'Sign in with a phone number to book, so the agency and monno can reach you.',
      );
    }

    const terms = await this.terms(em, dto);
    const now = new Date();
    // Resolved once, here; snapshotted below and never recomputed.
    const attribution = await this.attributions.resolveForOrder({
      attributionId: attributionKey,
      tourId: terms.tour.id,
      at: now,
    });

    let order: TourOrderEntity;
    try {
      order = await em.transactional(async (tx) => {
        const tour = await this.lockTour(tx, terms.tour.id);
        const remaining = await this.seatsLeft(tx, tour, terms.departure?.id);
        if (remaining != null && remaining < dto.travelerCount) {
          throw this.insufficientSeats(remaining);
        }

        const immediate = terms.path === TourOrderPath.IMMEDIATE;
        const created = tx.create(TourOrderEntity, {
          reference: await this.freshReference(tx),
          requestKey: dto.requestKey,
          fingerprint,
          traveler: tx.getReference(UserEntity, traveler.id),
          contactPhone: traveler.phone!,
          tour,
          tourTitle: tour.title ?? null,
          departure: terms.departure
            ? tx.getReference(TourDepartureEntity, terms.departure.id)
            : null,
          ...this.bookedDates(terms),
          variant: terms.variant
            ? tx.getReference(TourVariantEntity, terms.variant.id)
            : null,
          variantLabel: terms.variant?.hotelName ?? null,
          agency: tx.getReference(AgencyEntity, tour.agency.id),
          offer: tx.getReference(PartnerOfferEntity, terms.offer.id),
          path: terms.path,
          travelerCount: dto.travelerCount,
          travelerNote: dto.travelerNote || null,
          status: immediate
            ? TourOrderStatus.AWAITING_PAYMENT
            : TourOrderStatus.REQUESTED,
          heldSeats: immediate ? dto.travelerCount : 0,
          amountMinor: immediate ? terms.amountMinor : null,
          currencyCode: immediate ? TOUR_ORDER_CURRENCY : null,
          listedPriceAmount: terms.listed?.amount ?? null,
          listedPriceCurrency: terms.listed?.currency ?? null,
          listedPriceAddOnAmount: terms.listed?.addOnAmount ?? null,
          listedPriceAddOnCurrency: terms.listed?.addOnCurrency ?? null,
          exchangeRates:
            immediate && terms.rates.length
              ? terms.rates.map(toOrderRate)
              : null,
          paymentDeadline: immediate
            ? new Date(now.getTime() + CHECKOUT_HOLD_MINUTES * 60_000)
            : null,
          cancellationPolicy: terms.offer.cancellationPolicy,
          policyAcceptedAt: now,
          partner: attribution
            ? tx.getReference(PartnerEntity, attribution.partnerId)
            : null,
          partnerAttribution: attribution
            ? await tx.findOneOrFail(PartnerAttributionEntity, {
                key: attribution.attributionId,
              })
            : null,
          commissionBasisPoints: attribution?.commissionBasisPoints ?? null,
        });
        if (immediate) await this.openPayable(tx, created);
        this.transition(
          tx,
          created,
          immediate
            ? TourOrderTransitionKind.CHECKOUT_STARTED
            : TourOrderTransitionKind.REQUESTED,
          traveler,
        );
        await tx.flush();
        return created;
      });
    } catch (error) {
      // Two copies of one submit raced; the loser answers with the winner.
      if (!(error instanceof UniqueConstraintViolationException)) throw error;
      const winner = await this.byRequestKey(dto.requestKey);
      if (!winner) throw error;
      return this.replay(winner, traveler, fingerprint);
    }

    // After the commit and only on first creation; the notifier never throws.
    // An immediate order needs nothing from the agency until it is paid (034).
    if (order.path === TourOrderPath.QUOTE) {
      await this.notifier.notifyMembers(
        terms.tour.agency.id,
        NotificationEvent.TOUR_ORDER_REQUESTED,
        {
          message: 'A traveler asked to book one of your tours.',
          link: `/dashboard/bookings/${order.reference}`,
          metadata: {
            reference: order.reference,
            tourTitle: order.tourTitle ?? null,
            travelerCount: order.travelerCount,
          },
        },
      );
    }

    return this.travelerDetail(traveler.id, order.reference);
  }

  async listMine(
    travelerId: number,
    query: TourOrderListQueryDto,
  ): Promise<TravelerTourOrderListResponse> {
    const em = this.em.fork();
    const where: FilterQuery<TourOrderEntity> = { traveler: travelerId };
    if (query.status) where.status = query.status;
    const [rows, total] = await em.findAndCount(TourOrderEntity, where, {
      populate: ['tour', 'agency', 'payable'],
      orderBy: { created_at: 'DESC', id: 'DESC' },
      limit: query.limit ?? TOUR_ORDER_PAGE_SIZE,
      offset: query.offset ?? 0,
    });
    return { items: rows.map((row) => this.toTraveler(row)), total };
  }

  async travelerDetail(
    travelerId: number,
    reference: string,
  ): Promise<TravelerTourOrder> {
    const order = await this.em
      .fork()
      .findOne(
        TourOrderEntity,
        { reference: this.validReference(reference), traveler: travelerId },
        { populate: ['tour', 'agency', 'payable'] },
      );
    if (!order) throw this.notFound(reference);
    return this.toTraveler(order);
  }

  /**
   * Unpaid only; repeating a cancel answers with the canceled order. The
   * payable is closed first: once it is closed no payment can settle, and a
   * settled one refuses, which is how a payment that got there first wins.
   */
  async cancel(
    traveler: UserEntity,
    reference: string,
  ): Promise<TravelerTourOrder> {
    const current = await this.em
      .fork()
      .findOne(
        TourOrderEntity,
        { reference: this.validReference(reference), traveler: traveler.id },
        { populate: ['payable'] },
      );
    if (!current) throw this.notFound(reference);
    if (
      current.payable &&
      TRAVELER_CANCELABLE_STATUSES.includes(current.status) &&
      !(await this.closePayable(current.payable.publicId))
    ) {
      throw this.alreadyPaid(current.status);
    }

    await this.em.transactional(async (em) => {
      const order = await em.findOne(
        TourOrderEntity,
        { reference: this.validReference(reference), traveler: traveler.id },
        { lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true },
      );
      if (!order) throw this.notFound(reference);
      if (order.status === TourOrderStatus.CANCELED) return;
      if (order.paidAt) throw this.alreadyPaid(order.status);
      if (!TRAVELER_CANCELABLE_STATUSES.includes(order.status)) {
        throw new CodedConflictException(
          'tour_order.not_cancelable',
          'This booking can no longer be canceled here; contact support.',
          { status: order.status },
        );
      }
      order.status = TourOrderStatus.CANCELED;
      order.canceledAt = new Date();
      order.heldSeats = 0;
      this.transition(em, order, TourOrderTransitionKind.CANCELED, traveler);
    });
    return this.travelerDetail(traveler.id, reference);
  }

  // --- agency ---

  /**
   * The agency's bookings in one view (`AgencyTourOrderView`), optionally for
   * one tour or one of its dates. Each view is sorted by what the agency works
   * against: the nearest decision or payment deadline, or the nearest
   * departure. Counts follow the same tour and date filter.
   */
  async listForAgency(
    agencyId: number,
    query: AgencyTourOrderListQueryDto,
  ): Promise<AgencyTourOrderListResponse> {
    const em = this.em.fork();
    const view = query.view ?? AgencyTourOrderView.ACTION;
    const today = startOfToday();
    const base: FilterQuery<TourOrderEntity> = { agency: agencyId };
    if (query.tourId) base.tour = query.tourId;
    if (query.departureId) base.departure = query.departureId;

    const views = Object.values(AgencyTourOrderView);
    const [[rows, total], counts, scope] = await Promise.all([
      em.findAndCount(
        TourOrderEntity,
        { $and: [base, this.agencyViewWhere(view, today)] },
        {
          populate: ['tour', 'traveler', 'payable'],
          orderBy: this.agencyViewOrder(view),
          limit: query.limit ?? TOUR_ORDER_PAGE_SIZE,
          offset: query.offset ?? 0,
        },
      ),
      Promise.all(
        views.map((each) =>
          em.count(TourOrderEntity, {
            $and: [base, this.agencyViewWhere(each, today)],
          }),
        ),
      ),
      this.agencyListScope(em, agencyId, query),
    ]);
    return {
      items: rows.map((row) => this.toAgencySummary(row)),
      total,
      counts: Object.fromEntries(
        views.map((each, index) => [each, counts[index]]),
      ) as Record<AgencyTourOrderView, number>,
      scope,
    };
  }

  /** Every order falls in exactly one view; see `AgencyTourOrderView`. */
  private agencyViewWhere(
    view: AgencyTourOrderView,
    today: Date,
  ): FilterQuery<TourOrderEntity> {
    const final = {
      status: TourOrderStatus.PAID,
      finalConfirmedAt: { $ne: null },
    };
    switch (view) {
      case AgencyTourOrderView.ACTION:
        return {
          $or: [
            { status: TourOrderStatus.REQUESTED },
            { status: TourOrderStatus.PAID, finalConfirmedAt: null },
          ],
        };
      case AgencyTourOrderView.AWAITING_PAYMENT:
        return {
          status: {
            $in: [TourOrderStatus.AWAITING_PAYMENT, TourOrderStatus.CONFIRMED],
          },
        };
      case AgencyTourOrderView.UPCOMING:
        return {
          ...final,
          $or: [{ departureDate: null }, { departureDate: { $gte: today } }],
        };
      case AgencyTourOrderView.CLOSED:
        return {
          $or: [
            {
              status: {
                $in: [
                  TourOrderStatus.DECLINED,
                  TourOrderStatus.CANCELED,
                  TourOrderStatus.EXPIRED,
                  TourOrderStatus.REFUND_PENDING,
                  TourOrderStatus.REFUNDED,
                ],
              },
            },
            { ...final, departureDate: { $lt: today } },
          ],
        };
    }
  }

  private agencyViewOrder(view: AgencyTourOrderView) {
    switch (view) {
      // A paid booking's decision deadline first; a quote request has none,
      // so the oldest waits least after them.
      case AgencyTourOrderView.ACTION:
        return {
          finalDecisionDeadline: QueryOrder.ASC_NULLS_LAST,
          created_at: QueryOrder.ASC,
          id: QueryOrder.ASC,
        };
      case AgencyTourOrderView.AWAITING_PAYMENT:
        return {
          paymentDeadline: QueryOrder.ASC_NULLS_LAST,
          id: QueryOrder.ASC,
        };
      case AgencyTourOrderView.UPCOMING:
        return {
          departureDate: QueryOrder.ASC_NULLS_LAST,
          id: QueryOrder.ASC,
        };
      case AgencyTourOrderView.CLOSED:
        return { created_at: QueryOrder.DESC, id: QueryOrder.DESC };
    }
  }

  /**
   * The named tour and date, read only within this agency: another agency's
   * id gives no scope, and the list filtered by it is empty.
   */
  private async agencyListScope(
    em: EntityManager,
    agencyId: number,
    query: AgencyTourOrderListQueryDto,
  ): Promise<AgencyTourOrderListResponse['scope']> {
    if (!query.tourId) return null;
    const tour = await em.findOne(
      TourEntity,
      { id: query.tourId, agency: agencyId },
      { fields: ['id', 'title'] },
    );
    if (!tour) return null;
    const departure = query.departureId
      ? await em.findOne(
          TourDepartureEntity,
          { id: query.departureId, tour: tour.id },
          { fields: ['id', 'departureDate'] },
        )
      : null;
    return {
      tour: { id: tour.id, title: tour.title ?? null },
      departure: departure
        ? {
            id: departure.id,
            departureDate: departure.departureDate.toISOString(),
          }
        : null,
    };
  }

  async agencyDetail(
    agencyId: number,
    reference: string,
  ): Promise<AgencyTourOrderDetail> {
    const em = this.em.fork();
    const order = await em.findOne(
      TourOrderEntity,
      { reference: this.validReference(reference), agency: agencyId },
      {
        populate: [
          'tour',
          'tour.agency',
          'departure',
          'variant',
          'traveler',
          'decidedBy',
          'payable',
        ],
      },
    );
    if (!order) throw this.notFound(reference);

    const [transitions, remaining] = await Promise.all([
      em.find(
        TourOrderTransitionEntity,
        { order: order.id },
        { populate: ['actor'], orderBy: { created_at: 'ASC', id: 'ASC' } },
      ),
      order.tour
        ? this.seatsLeft(em, order.tour, order.departure?.id)
        : Promise.resolve(null),
    ]);

    return {
      ...this.toAgencySummary(order),
      contactPhone: order.contactPhone,
      travelerNote: order.travelerNote ?? null,
      suggestedAmountMinor: await this.suggestedAmount(order),
      remainingSeats: remaining,
      declineReason: order.declineReason ?? null,
      declineNote: order.declineNote ?? null,
      cancellationPolicy: order.cancellationPolicy,
      commissionBasisPoints: order.partner
        ? order.commissionBasisPoints ?? null
        : null,
      commission: partnerCommission(order),
      decidedBy: personName(order.decidedBy),
      transitions: transitions.map((transition) => ({
        kind: transition.kind,
        // Platform staff identities are only shown in the admin queues.
        actor:
          transition.kind === TourOrderTransitionKind.REFUNDED ||
          transition.kind === TourOrderTransitionKind.PAID_OUT
            ? null
            : personName(transition.actor),
        reason: transition.reason ?? null,
        at: transition.created_at.toISOString(),
      })),
    };
  }

  // --- partner ---

  /**
   * The orders attributed to an approved partner (E10-9), newest first. The
   * caller resolves `partnerId` from the session, so another partner's order
   * is simply absent. Totals cover every paid order, since only `paid` earns a
   * pending or payable commission.
   */
  async listForPartner(
    partnerId: number,
    query: TourOrderPageQueryDto,
  ): Promise<PartnerTourOrderListResponse> {
    const em = this.em.fork();
    const where: FilterQuery<TourOrderEntity> = { partner: partnerId };
    const [[rows, total], paid] = await Promise.all([
      em.findAndCount(TourOrderEntity, where, {
        populate: ['tour'],
        orderBy: { created_at: 'DESC', id: 'DESC' },
        limit: query.limit ?? TOUR_ORDER_PAGE_SIZE,
        offset: query.offset ?? 0,
      }),
      em.find(TourOrderEntity, { ...where, status: TourOrderStatus.PAID }),
    ]);
    const totals = { pending: 0, payable: 0 };
    const today = startOfToday();
    for (const order of paid) {
      const commission = partnerCommission(order, today);
      if (commission?.state === 'pending' || commission?.state === 'payable') {
        totals[commission.state] += commission.amountMinor ?? 0;
      }
    }
    return {
      items: rows.map((row) => this.toPartnerOrder(row, today)),
      total,
      totals: { ...totals, currencyCode: TOUR_ORDER_CURRENCY },
    };
  }

  /**
   * Quote the order: the final toman total and a payment deadline. When the
   * departure has an entered capacity the seats are held until then, under
   * the tour lock, so a quote and a checkout cannot both take the last seat.
   */
  async confirm(
    agencyId: number,
    actor: UserEntity,
    reference: string,
    dto: ConfirmTourOrderDto,
  ): Promise<AgencyTourOrderDetail> {
    const confirmed = await this.em.transactional(async (em) => {
      const order = await this.lockAgencyOrder(em, agencyId, reference);
      this.requireRequested(order);
      if (!order.tour) {
        throw new CodedConflictException(
          'tour_order.tour_unavailable',
          'This tour no longer exists, so the booking cannot be confirmed.',
        );
      }
      const tour = await this.lockTour(em, order.tour.id);
      const remaining = await this.seatsLeft(em, tour, order.departure?.id);
      if (remaining != null && remaining < order.travelerCount) {
        throw this.insufficientSeats(remaining);
      }

      const now = new Date();
      order.status = TourOrderStatus.CONFIRMED;
      order.heldSeats = remaining == null ? 0 : order.travelerCount;
      order.amountMinor = dto.amountMinor;
      order.currencyCode = TOUR_ORDER_CURRENCY;
      order.exchangeRates = await this.quoteRates(order);
      order.paymentDeadline = new Date(
        now.getTime() + dto.paymentDeadlineHours * 3600_000,
      );
      order.confirmedAt = now;
      order.decidedBy = em.getReference(UserEntity, actor.id);
      await this.openPayable(em, order);
      this.transition(em, order, TourOrderTransitionKind.CONFIRMED, actor);
      return order;
    });

    await this.tellTraveler(confirmed, NotificationEvent.TOUR_ORDER_CONFIRMED, {
      message: `Your booking ${confirmed.reference} was confirmed.`,
      sms: (url) => ({
        template: SmsTemplate.TOUR_ORDER_CONFIRMED,
        params: {
          reference: confirmed.reference,
          amountMinor: confirmed.amountMinor!,
          deadline: confirmed.paymentDeadline!.toISOString(),
          url,
        },
      }),
    });
    return this.agencyDetail(agencyId, reference);
  }

  async decline(
    agencyId: number,
    actor: UserEntity,
    reference: string,
    dto: DeclineTourOrderDto,
  ): Promise<AgencyTourOrderDetail> {
    const declined = await this.em.transactional(async (em) => {
      const order = await this.lockAgencyOrder(em, agencyId, reference);
      this.requireRequested(order);
      order.status = TourOrderStatus.DECLINED;
      order.declineReason = dto.reason;
      order.declineNote = dto.note || null;
      order.declinedAt = new Date();
      order.decidedBy = em.getReference(UserEntity, actor.id);
      this.transition(
        em,
        order,
        TourOrderTransitionKind.DECLINED,
        actor,
        dto.reason,
      );
      return order;
    });

    await this.tellTraveler(declined, NotificationEvent.TOUR_ORDER_DECLINED, {
      message: `Your booking ${declined.reference} was declined.`,
      sms: (url) => ({
        template: SmsTemplate.TOUR_ORDER_DECLINED,
        params: { reference: declined.reference, url },
      }),
    });
    return this.agencyDetail(agencyId, reference);
  }

  /**
   * Immediate path, after payment: the agency confirms at the paid price.
   * Serialized with the final decline and the timeout by the order row lock;
   * the first one wins, so a late confirmation cannot finalize the booking.
   */
  async finalize(
    agencyId: number,
    actor: UserEntity,
    reference: string,
  ): Promise<AgencyTourOrderDetail> {
    const order = await this.em.transactional(async (em) => {
      const order = await this.lockAgencyOrder(em, agencyId, reference);
      this.requireAwaitingFinal(order, new Date());
      order.finalConfirmedAt = new Date();
      order.decidedBy = em.getReference(UserEntity, actor.id);
      this.transition(
        em,
        order,
        TourOrderTransitionKind.FINAL_CONFIRMED,
        actor,
      );
      return order;
    });

    await this.tellTraveler(
      order,
      NotificationEvent.TOUR_ORDER_FINAL_CONFIRMED,
      {
        message: `Your booking ${order.reference} is final.`,
        sms: (url) => ({
          template: SmsTemplate.TOUR_ORDER_FINAL_CONFIRMED,
          params: { reference: order.reference, url },
        }),
      },
    );
    return this.agencyDetail(agencyId, reference);
  }

  /** Immediate path, after payment: the agency declines; the refund is queued. */
  async finalDecline(
    agencyId: number,
    actor: UserEntity,
    reference: string,
    dto: DeclineTourOrderDto,
  ): Promise<AgencyTourOrderDetail> {
    const order = await this.em.transactional(async (em) => {
      const order = await this.lockAgencyOrder(em, agencyId, reference);
      const now = new Date();
      this.requireAwaitingFinal(order, now);
      order.declineReason = dto.reason;
      order.declineNote = dto.note || null;
      order.declinedAt = now;
      order.decidedBy = em.getReference(UserEntity, actor.id);
      this.requestRefund(
        em,
        order,
        TourOrderRefundReason.AGENCY_DECLINED,
        now,
        actor,
        dto.reason,
      );
      return order;
    });

    await this.afterRefundRequested(order);
    return this.agencyDetail(agencyId, reference);
  }

  // --- admin: manual refunds ---

  async listRefunds(
    query: TourOrderRefundListQueryDto,
  ): Promise<TourOrderRefundListResponse> {
    const em = this.em.fork();
    const status = query.status ?? TourOrderStatus.REFUND_PENDING;
    const [rows, total] = await em.findAndCount(
      TourOrderEntity,
      { status },
      {
        populate: ['tour', 'agency', 'traveler', 'refundedBy'],
        orderBy:
          status === TourOrderStatus.REFUND_PENDING
            ? { refundRequestedAt: 'ASC', id: 'ASC' }
            : { refundedAt: 'DESC', id: 'DESC' },
        limit: query.limit ?? TOUR_ORDER_PAGE_SIZE,
        offset: query.offset ?? 0,
      },
    );
    const [pending, refunded] = await Promise.all([
      em.count(TourOrderEntity, { status: TourOrderStatus.REFUND_PENDING }),
      em.count(TourOrderEntity, { status: TourOrderStatus.REFUNDED }),
    ]);
    return {
      items: rows.map((row) => this.toRefundItem(row)),
      total,
      counts: { refund_pending: pending, refunded },
    };
  }

  /**
   * Record the manual transfer. The amount is the order's refund amount,
   * never typed. Repeating with the same transfer reference answers with the
   * order; a different reference is refused.
   */
  async recordRefund(
    admin: UserEntity,
    reference: string,
    dto: RecordTourOrderRefundDto,
  ): Promise<TourOrderRefundQueueItem> {
    const done = await this.em.transactional(async (em) => {
      const order = await em.findOne(
        TourOrderEntity,
        { reference: this.validReference(reference) },
        { lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true },
      );
      if (!order) throw this.notFound(reference);
      if (order.status === TourOrderStatus.REFUNDED) {
        if (order.refundTransferReference === dto.transferReference) {
          return null;
        }
        throw new CodedConflictException(
          'tour_order.already_refunded',
          'This refund was already recorded with another transfer reference.',
        );
      }
      if (order.status !== TourOrderStatus.REFUND_PENDING) {
        throw new CodedConflictException(
          'tour_order.not_refund_pending',
          'This booking has no refund waiting.',
          { status: order.status },
        );
      }
      order.status = TourOrderStatus.REFUNDED;
      order.refundedAt = new Date();
      order.refundTransferReference = dto.transferReference;
      order.refundedBy = em.getReference(UserEntity, admin.id);
      this.transition(em, order, TourOrderTransitionKind.REFUNDED, admin);
      return order;
    });

    if (done) {
      await this.tellTraveler(done, NotificationEvent.TOUR_ORDER_REFUNDED, {
        message: `The refund for booking ${done.reference} was transferred.`,
        sms: (url) => ({
          template: SmsTemplate.TOUR_ORDER_REFUNDED,
          params: {
            reference: done.reference,
            amountMinor: done.refundAmountMinor!,
            transferReference: done.refundTransferReference!,
            url,
          },
        }),
      });
    }

    const order = await this.em
      .fork()
      .findOneOrFail(
        TourOrderEntity,
        { reference: this.validReference(reference) },
        { populate: ['tour', 'agency', 'traveler', 'refundedBy'] },
      );
    return this.toRefundItem(order);
  }

  async listPayouts(
    query: TourOrderPayoutListQueryDto,
  ): Promise<TourOrderPayoutListResponse> {
    const em = this.em.fork();
    const due = query.status !== 'paid_out';
    const [[rows, total], otherCount] = await Promise.all([
      em.findAndCount(TourOrderEntity, due ? payoutDue : payoutRecorded, {
        populate: payoutPopulate,
        orderBy: due
          ? { finalConfirmedAt: 'ASC', id: 'ASC' }
          : { paidOutAt: 'DESC', id: 'DESC' },
        limit: query.limit ?? TOUR_ORDER_PAGE_SIZE,
        offset: query.offset ?? 0,
      }),
      em.count(TourOrderEntity, due ? payoutRecorded : payoutDue),
    ]);
    return {
      items: rows.map((row) => this.toPayoutItem(row)),
      total,
      counts: {
        due: due ? total : otherCount,
        paid_out: due ? otherCount : total,
      },
    };
  }

  async recordPayout(
    admin: UserEntity,
    reference: string,
    dto: RecordTourOrderPayoutDto,
  ): Promise<TourOrderPayoutQueueItem> {
    const normalized = this.validReference(reference);
    const done = await this.em.transactional(async (em) => {
      const order = await em.findOne(
        TourOrderEntity,
        { reference: normalized },
        { lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true },
      );
      if (!order) throw this.notFound(reference);
      if (order.paidOutAt) {
        if (
          order.payoutAmountMinor === dto.amountMinor &&
          order.payoutTransferReference === dto.transferReference
        ) {
          return null;
        }
        throw new CodedConflictException(
          'tour_order.already_paid_out',
          'A different payout was already recorded for this booking.',
        );
      }
      if (
        order.status !== TourOrderStatus.PAID ||
        !order.finalConfirmedAt ||
        order.amountMinor == null
      ) {
        throw new CodedConflictException(
          'tour_order.not_payable_out',
          'This booking is not eligible for payout.',
        );
      }
      if (dto.amountMinor > order.amountMinor) {
        throw validationExceptionFactory([
          {
            property: 'amountMinor',
            constraints: { max: 'Exceeds paid amount.' },
          },
        ]);
      }

      order.payoutAmountMinor = dto.amountMinor;
      order.payoutTransferReference = dto.transferReference;
      order.paidOutAt = new Date();
      order.paidOutBy = em.getReference(UserEntity, admin.id);
      this.transition(em, order, TourOrderTransitionKind.PAID_OUT, admin);
      return order;
    });

    if (done) {
      await this.notifier.notifyMembers(
        done.agency.id,
        NotificationEvent.TOUR_ORDER_PAID_OUT,
        {
          message: `monno transferred ${dto.amountMinor} toman for booking ${done.reference}.`,
          link: `/dashboard/bookings/${done.reference}`,
          metadata: {
            reference: done.reference,
            amountMinor: dto.amountMinor,
            currencyCode: done.currencyCode ?? TOUR_ORDER_CURRENCY,
          },
        },
      );
    }

    const order = await this.em
      .fork()
      .findOneOrFail(
        TourOrderEntity,
        { reference: normalized },
        { populate: payoutPopulate },
      );
    return this.toPayoutItem(order);
  }

  // --- payment ---

  /**
   * The `tour_order` settlement handler. Runs inside the payment core's
   * effect transaction, so it only writes through `em` and never notifies:
   * the per-minute sweep (`notifyPaid`) sends the paid notifications.
   * Idempotent on `settlementId`. An order that already ended (a race the
   * payable close should prevent) throws, so the effect lands in the core's
   * review queue instead of resurrecting the order.
   */
  async applySettlement(
    event: PayableSettledEvent,
    em: EntityManager,
  ): Promise<void> {
    const payable = await em.findOneOrFail(PayableEntity, {
      publicId: event.payablePublicId,
    });
    const order = await em.findOne(
      TourOrderEntity,
      { payable: payable.id },
      { lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true },
    );
    if (!order) {
      throw new Error(`No tour order owns payable ${event.payablePublicId}`);
    }
    if (order.settlementId === event.settlementId) return;
    if (order.settlementId) {
      throw new Error(
        `Tour order ${order.reference} already applied settlement ${order.settlementId}`,
      );
    }
    if (
      order.status !== TourOrderStatus.AWAITING_PAYMENT &&
      order.status !== TourOrderStatus.CONFIRMED
    ) {
      throw new Error(
        `Tour order ${order.reference} is ${order.status}; settlement ${event.settlementId} needs review`,
      );
    }
    if (
      event.amountMinor !== order.amountMinor ||
      event.currencyCode !== order.currencyCode
    ) {
      throw new Error(
        `Settlement ${event.settlementId} does not match tour order ${order.reference}`,
      );
    }

    const paidAt = event.settledAt;
    order.status = TourOrderStatus.PAID;
    order.paidAt = paidAt;
    order.settlementId = event.settlementId;
    order.paidNotifiedAt = null;
    if (order.path === TourOrderPath.QUOTE) {
      // The agency already confirmed this price: payment completes it.
      order.finalConfirmedAt = paidAt;
    } else {
      // Counted from when the agency can first act on it, so a delayed
      // effect delivery does not eat into the agency's window.
      order.finalDecisionDeadline = new Date(
        Math.max(paidAt.getTime(), Date.now()) +
          FINAL_DECISION_HOURS * 3600_000,
      );
    }
    this.transition(em, order, TourOrderTransitionKind.PAID, null);
  }

  // --- expiry ---

  /**
   * End unpaid checkouts and quotes past their deadline, releasing their
   * seats. Each order is re-read under its row lock, so a cancel or (034) a
   * payment that got there first wins and the release happens once.
   */
  async expireDue(now = new Date()): Promise<number> {
    const due = await this.em.fork().find(
      TourOrderEntity,
      {
        status: { $in: EXPIRING_STATUSES },
        paymentDeadline: { $lte: now },
      },
      {
        populate: ['payable'],
        limit: EXPIRY_BATCH,
        orderBy: { paymentDeadline: 'ASC' },
      },
    );

    let expired = 0;
    for (const { id, payable } of due) {
      try {
        // A settled payable means the payment won: leave the order to the
        // settlement handler.
        if (payable && !(await this.closePayable(payable.publicId))) continue;
        const done = await this.em.fork().transactional(async (em) => {
          const order = await em.findOne(
            TourOrderEntity,
            { id },
            { lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true },
          );
          if (
            !order ||
            !EXPIRING_STATUSES.includes(order.status) ||
            !order.paymentDeadline ||
            order.paymentDeadline > now
          ) {
            return false;
          }
          order.status = TourOrderStatus.EXPIRED;
          order.expiredAt = now;
          order.heldSeats = 0;
          this.transition(em, order, TourOrderTransitionKind.EXPIRED, null);
          return true;
        });
        if (done) expired++;
      } catch (error) {
        this.logger.warn(
          `Could not expire tour order ${id}: ${(error as Error).message}`,
        );
      }
    }
    return expired;
  }

  /**
   * Immediate orders the agency let pass their final-decision deadline: the
   * seats return and the refund is queued, once, under the order lock.
   */
  async expireFinalDecisions(now = new Date()): Promise<number> {
    const due = await this.em.fork().find(
      TourOrderEntity,
      {
        status: TourOrderStatus.PAID,
        path: TourOrderPath.IMMEDIATE,
        finalConfirmedAt: null,
        finalDecisionDeadline: { $lte: now },
      },
      {
        fields: ['id'],
        limit: EXPIRY_BATCH,
        orderBy: { finalDecisionDeadline: 'ASC' },
      },
    );

    let ended = 0;
    for (const { id } of due) {
      try {
        const order = await this.em.fork().transactional(async (em) => {
          const order = await em.findOne(
            TourOrderEntity,
            { id },
            { lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true },
          );
          if (
            !order ||
            !this.awaitingFinal(order) ||
            order.finalDecisionDeadline! > now
          ) {
            return null;
          }
          this.requestRefund(
            em,
            order,
            TourOrderRefundReason.AGENCY_TIMEOUT,
            now,
            null,
          );
          return order;
        });
        if (order) {
          ended++;
          await this.afterRefundRequested(order);
        }
      } catch (error) {
        this.logger.warn(
          `Could not time out tour order ${id}: ${(error as Error).message}`,
        );
      }
    }
    return ended;
  }

  /**
   * Send the paid notifications the settlement handler could not. Each order
   * is claimed under its row lock before anything is sent, so a payment is
   * announced once even when two ticks overlap.
   */
  async notifyPaid(): Promise<number> {
    const due = await this.em
      .fork()
      .find(
        TourOrderEntity,
        { paidAt: { $ne: null }, paidNotifiedAt: null },
        { fields: ['id'], limit: EXPIRY_BATCH, orderBy: { paidAt: 'ASC' } },
      );

    let sent = 0;
    for (const { id } of due) {
      try {
        const order = await this.em.fork().transactional(async (em) => {
          const order = await em.findOne(
            TourOrderEntity,
            { id },
            { lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true },
          );
          if (!order || order.paidNotifiedAt) return null;
          order.paidNotifiedAt = new Date();
          return order;
        });
        if (!order) continue;
        sent++;

        const awaitingAgency = order.path === TourOrderPath.IMMEDIATE;
        await this.notifier.notifyMembers(
          order.agency.id,
          NotificationEvent.TOUR_ORDER_PAID,
          {
            message: awaitingAgency
              ? 'A traveler paid for a booking. Confirm it before the deadline.'
              : 'A traveler paid for a booking you confirmed.',
            link: `/dashboard/bookings/${order.reference}`,
            priority: awaitingAgency ? 'high' : 'normal',
            metadata: {
              reference: order.reference,
              tourTitle: order.tourTitle ?? null,
              amountMinor: order.amountMinor,
              awaitingAgency,
              deadline: order.finalDecisionDeadline?.toISOString() ?? null,
            },
          },
        );
        await this.tellTraveler(order, NotificationEvent.TOUR_ORDER_PAID, {
          message: `Your payment for booking ${order.reference} was received.`,
          sms: (url) => ({
            template: SmsTemplate.TOUR_ORDER_PAID,
            params: {
              reference: order.reference,
              amountMinor: order.amountMinor!,
              awaitingAgency,
              url,
            },
          }),
          metadata: { amountMinor: order.amountMinor, awaitingAgency },
        });
      } catch (error) {
        this.logger.warn(
          `Could not announce payment of tour order ${id}: ${
            (error as Error).message
          }`,
        );
      }
    }
    return sent;
  }

  // --- helpers ---

  /**
   * The bookable tour, the chosen date and option, and the path. Bookable means the
   * public-listing rule plus an `open` offer; anything else is refused as
   * `tour_order.not_bookable` whatever the reason, so the answer does not
   * reveal which.
   */
  private async terms(
    em: EntityManager,
    input: Pick<
      CreateTourOrderDto,
      'tourId' | 'variantId' | 'departureId' | 'travelerCount'
    >,
  ): Promise<BookingTerms> {
    const tour = await em.findOne(
      TourEntity,
      {
        ...publicVisibilityWhere(),
        id: input.tourId,
      } as FilterQuery<TourEntity>,
      { populate: ['agency', 'variants', 'departures'] },
    );
    const offer = tour
      ? await em.findOne(PartnerOfferEntity, {
          tour: tour.id,
          status: PartnerOfferStatus.OPEN,
        })
      : null;
    if (!tour || !offer) {
      throw new CodedConflictException(
        'tour_order.not_bookable',
        'This tour cannot be booked on monno right now.',
        { tourId: input.tourId },
      );
    }

    const dated = tour.departures.getItems();
    const departures = bookableDepartures(dated);
    const departure =
      departures.find((item) => item.id === input.departureId) ?? null;
    if (departures.length && !input.departureId) {
      throw new CodedBadRequestException(
        'tour_order.departure_required',
        'Choose a departure date to book.',
      );
    }
    if (input.departureId && !departure) {
      throw new CodedBadRequestException(
        'tour_order.departure_invalid',
        'That date can no longer be booked on this tour.',
      );
    }

    const variants = tour.variants
      .getItems()
      .filter((variant) => variant.sourceStatus === TourSourceStatus.ACTIVE);
    let variant: TourVariantEntity | null = null;
    if (variants.length) {
      if (!input.variantId) {
        throw new CodedBadRequestException(
          'tour_order.variant_required',
          'Choose a hotel option to book.',
        );
      }
      variant = variants.find((item) => item.id === input.variantId) ?? null;
    }
    if (
      (variants.length && !variant) ||
      (!variants.length && input.variantId)
    ) {
      throw new CodedBadRequestException(
        'tour_order.variant_invalid',
        'That hotel option is not part of this tour.',
      );
    }

    // A dated tour whose upcoming dates are all filled has no date to choose:
    // the agency answers, and its tour-level seat count no longer applies.
    const noDate = dated.length > 0 && !departure;
    const seatCapacity =
      (dated.length ? departure?.seatCapacity : tour.seatCapacity) ?? null;

    // Immediate needs the agency's instant checkout and a final price. An
    // unknown seat count does not block it: the agency still decides after
    // payment. An entered one has to seat the party.
    const rates = await this.exchangeRates.currentRates();
    const listed = listedParts(tour, variant, departure);
    const unit = noDate
      ? null
      : this.finalUnitPrice(tour, variant, listed, rates);
    const immediate =
      tour.agency.instantCheckout &&
      unit != null &&
      (seatCapacity == null || seatCapacity >= input.travelerCount);
    return {
      tour,
      offer,
      variant,
      departure,
      seatCapacity,
      path: immediate ? TourOrderPath.IMMEDIATE : TourOrderPath.QUOTE,
      amountMinor: immediate ? unit.amount * input.travelerCount : null,
      listed,
      rates: immediate ? unit.rates : [],
    };
  }

  /** The dates the order records; a dateless order on a dated tour has none. */
  private bookedDates({ tour, departure }: BookingTerms) {
    const source = departure ?? (tour.departures.length ? null : tour);
    return {
      departureDate: source?.departureDate ?? null,
      returnDate: source?.returnDate ?? null,
    };
  }

  /**
   * Remaining seats for the order's date, or for a tour without departure
   * rows. Null when no count applies. A caller that decides on the answer must
   * hold the tour row's write lock in `em`'s transaction.
   */
  private async seatsLeft(
    em: EntityManager,
    tour: TourEntity,
    departureId: number | undefined,
  ): Promise<number | null> {
    if (departureId != null) {
      const departure = await em.findOneOrFail(
        TourDepartureEntity,
        { id: departureId },
        { refresh: true },
      );
      return remainingSeats(
        departure.seatCapacity,
        await heldSeatsForDeparture(em, departureId),
      );
    }
    if (await em.count(TourDepartureEntity, { tour: tour.id })) return null;
    return remainingSeats(
      tour.seatCapacity,
      await heldSeatsForTour(em, tour.id),
    );
  }

  /**
   * A per-person toman price the traveler can pay without the agency looking
   * again, or null. A room or total price, a price range (nothing listed), an
   * unknown basis or a filled option all need the agency's quote. A foreign or
   * mixed-currency price is converted at `rates`; without a current rate for
   * every component it needs the quote too
   * (docs/engine/tour-variants-and-pricing.md §Mixed-currency prices).
   */
  private finalUnitPrice(
    tour: TourEntity,
    variant: TourVariantEntity | null,
    listed: PriceParts | null,
    rates: RateTable,
  ): TomanPrice | null {
    const source = variant ?? tour;
    if (variant?.capacityStatus === TourCapacityStatus.FILLED) return null;
    if (
      !listed ||
      effectivePriceBasis(source, tour) !== TourPriceBasis.PER_PERSON
    ) {
      return null;
    }
    return toToman(listed, rates);
  }

  /**
   * Confirm-form prefill: per-person price × travelers, when the basis says
   * so — in toman, a foreign or mixed-currency price at today's rates.
   */
  private async suggestedAmount(
    order: TourOrderEntity,
  ): Promise<number | null> {
    const { tour, variant, departure } = order;
    if (
      !tour ||
      effectivePriceBasis(variant ?? tour, tour) !== TourPriceBasis.PER_PERSON
    ) {
      return null;
    }
    let parts = variant ? variantPriceParts(variant) : tourPriceParts(tour);
    if (!variant && departure?.priceAmount != null) {
      parts = departurePriceParts(departure);
    }
    if (parts.amount == null) return null;
    const rates = isTomanOnly(parts)
      ? new Map()
      : await this.exchangeRates.currentRates();
    const unit = toToman(parts, rates);
    return unit ? unit.amount * order.travelerCount : null;
  }

  /**
   * The rates a quote's amount is recorded against: today's, for the
   * currencies of the order's listed price — what the confirm form's
   * suggestion was converted at. Null for a plain toman listing.
   */
  private async quoteRates(
    order: TourOrderEntity,
  ): Promise<TourOrderExchangeRate[] | null> {
    const listed = orderListedParts(order);
    if (!listed || isTomanOnly(listed)) return null;
    const converted = toToman(listed, await this.exchangeRates.currentRates());
    return converted?.rates.length ? converted.rates.map(toOrderRate) : null;
  }

  /**
   * Create the order's payable in the caller's transaction, so the hold or
   * quote and what the traveler pays commit together.
   */
  private async openPayable(em: EntityManager, order: TourOrderEntity) {
    const title = order.tourTitle?.trim();
    const description = (
      title ? `${order.reference} · ${title}` : order.reference
    ).slice(0, PAYABLE_DESCRIPTION_MAX);
    order.payable = await this.payables.createPayable(
      {
        purpose: TOUR_ORDER_PAYABLE_PURPOSE,
        amountMinor: order.amountMinor!,
        currencyCode: order.currencyCode!,
        payerUserId: order.traveler.id,
        expiresAt: order.paymentDeadline!,
        returnPath: `/orders/${order.reference}`,
        description,
      },
      em,
    );
  }

  /** Close an open payable; false when it is already settled. */
  private async closePayable(publicId: string): Promise<boolean> {
    try {
      await this.payables.cancelPayable(publicId);
      return true;
    } catch (error) {
      if (
        error instanceof CodedConflictException &&
        error.code === 'payment.payable_settled'
      ) {
        return false;
      }
      throw error;
    }
  }

  private awaitingFinal(order: TourOrderEntity) {
    return (
      order.status === TourOrderStatus.PAID &&
      order.path === TourOrderPath.IMMEDIATE &&
      !order.finalConfirmedAt &&
      !!order.finalDecisionDeadline
    );
  }

  private requireAwaitingFinal(order: TourOrderEntity, now: Date) {
    if (!this.awaitingFinal(order) || order.finalDecisionDeadline! <= now) {
      throw new CodedConflictException(
        'tour_order.not_awaiting_final',
        'This booking is no longer waiting for your final confirmation.',
        { status: order.status },
      );
    }
  }

  /**
   * Decline or timeout after payment, under the order lock held by the
   * caller: the seats return and a full refund of the settled amount is
   * queued for an admin. Called only from `awaitingFinal`, so once.
   */
  private requestRefund(
    em: EntityManager,
    order: TourOrderEntity,
    reason: TourOrderRefundReason,
    now: Date,
    actor: UserEntity | null,
    declineReason?: TourOrderDeclineReason,
  ) {
    order.status = TourOrderStatus.REFUND_PENDING;
    order.heldSeats = 0;
    order.refundAmountMinor = order.amountMinor;
    order.refundReason = reason;
    order.refundRequestedAt = now;
    this.transition(
      em,
      order,
      TourOrderTransitionKind.REFUND_REQUESTED,
      actor,
      declineReason,
    );
  }

  /** After commit: tell the traveler, and every platform admin who transfers it. */
  private async afterRefundRequested(order: TourOrderEntity) {
    await this.tellTraveler(
      order,
      NotificationEvent.TOUR_ORDER_REFUND_PENDING,
      {
        message: `Booking ${order.reference} will be refunded in full.`,
        sms: (url) => ({
          template: SmsTemplate.TOUR_ORDER_REFUND_PENDING,
          params: {
            reference: order.reference,
            amountMinor: order.refundAmountMinor!,
            url,
          },
        }),
        metadata: { refundReason: order.refundReason },
      },
    );

    let admins: UserEntity[] = [];
    try {
      admins = await this.users.getAdminUsers();
    } catch (error) {
      this.logger.warn(
        `Could not resolve admins for refund ${order.reference}: ${
          (error as Error).message
        }`,
      );
    }
    for (const admin of admins) {
      await this.notifier.notifyUser(
        admin,
        NotificationEvent.TOUR_ORDER_REFUND_REQUESTED,
        {
          message: `Booking ${order.reference} needs a manual refund.`,
          link: '/dashboard/refunds',
          priority: 'high',
          metadata: {
            reference: order.reference,
            amountMinor: order.refundAmountMinor,
            refundReason: order.refundReason,
          },
        },
      );
    }
  }

  private alreadyPaid(status: TourOrderStatus) {
    return new CodedConflictException(
      'tour_order.already_paid',
      'This booking is paid, so it cannot be canceled here; contact support.',
      { status },
    );
  }

  private async lockTour(em: EntityManager, tourId: number) {
    return em.findOneOrFail(
      TourEntity,
      { id: tourId },
      {
        lockMode: LockMode.PESSIMISTIC_WRITE,
        refresh: true,
        populate: ['agency'],
      },
    );
  }

  private async lockAgencyOrder(
    em: EntityManager,
    agencyId: number,
    reference: string,
  ): Promise<TourOrderEntity> {
    const order = await em.findOne(
      TourOrderEntity,
      { reference: this.validReference(reference), agency: agencyId },
      { lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true },
    );
    if (!order) throw this.notFound(reference);
    return order;
  }

  private requireRequested(order: TourOrderEntity) {
    if (order.status !== TourOrderStatus.REQUESTED) {
      throw new CodedConflictException(
        'tour_order.not_requested',
        'This booking is no longer waiting for the agency.',
        { status: order.status },
      );
    }
  }

  private async byRequestKey(requestKey: string) {
    return this.em
      .fork()
      .findOne(
        TourOrderEntity,
        { requestKey },
        { populate: ['tour', 'agency', 'traveler', 'payable'] },
      );
  }

  private replay(
    prior: TourOrderEntity,
    traveler: UserEntity,
    fingerprint: string,
  ): TravelerTourOrder {
    if (
      prior.traveler.id !== traveler.id ||
      prior.fingerprint !== fingerprint
    ) {
      throw new CodedConflictException(
        'tour_order.key_conflict',
        'This request key was already used for a different booking.',
      );
    }
    return this.toTraveler(prior);
  }

  /** Six of 31 characters; a collision is rare enough to just draw again. */
  private async freshReference(em: EntityManager): Promise<string> {
    for (;;) {
      const reference = newOrderReference();
      if (!(await em.count(TourOrderEntity, { reference }))) return reference;
    }
  }

  private validReference(reference: string): string {
    const normalized = reference.trim().toUpperCase();
    if (!TOUR_ORDER_REFERENCE_PATTERN.test(normalized)) {
      throw this.notFound(reference);
    }
    return normalized;
  }

  private transition(
    em: EntityManager,
    order: TourOrderEntity,
    kind: TourOrderTransitionKind,
    actor: UserEntity | null,
    reason?: TourOrderTransitionEntity['reason'],
  ) {
    em.create(TourOrderTransitionEntity, {
      order,
      agency: order.agency,
      kind,
      actor: actor ? em.getReference(UserEntity, actor.id) : null,
      reason: reason ?? null,
    });
  }

  /** In-app plus the escalation (SMS, or email when the account has one). */
  private async tellTraveler(
    order: TourOrderEntity,
    event: NotificationEvent,
    content: {
      message: string;
      sms: (url: string) => SmsContent;
      metadata?: Record<string, unknown>;
    },
  ) {
    const traveler = await this.em
      .fork()
      .findOne(UserEntity, { id: order.traveler.id });
    if (!traveler) return;
    const path = this.orderPath(order.reference, traveler.locale);
    const url = `${this.publicOrigin()}${path}`;

    await this.notifier.notifyUser(traveler, event, {
      message: content.message,
      link: path,
      escalate: true,
      sms: content.sms(url),
      metadata: {
        reference: order.reference,
        tourTitle: order.tourTitle ?? null,
        ...content.metadata,
      },
    });
  }

  /** The traveler's order page, in their recorded language (`as-needed` prefix). */
  private orderPath(reference: string, locale?: string | null) {
    const prefix = resolveLocale(locale) === 'en' ? '/en' : '';
    return `${prefix}/orders/${reference}`;
  }

  private publicOrigin() {
    return this.config
      .get<string>('APP_PUBLIC_URL', 'http://localhost:8000')
      .replace(/\/$/, '');
  }

  private toTour(order: TourOrderEntity): TourOrderTour {
    return {
      id: order.tour?.id ?? null,
      title: order.tour?.title ?? order.tourTitle ?? null,
      departureDate: order.departureDate?.toISOString() ?? null,
    };
  }

  /** Payment, final decision and refund facts both sides read. */
  private toPayment(order: TourOrderEntity): TourOrderPayment {
    const iso = (date?: Date | null) => date?.toISOString() ?? null;
    return {
      payablePublicId: order.payable?.publicId ?? null,
      payableStatus: order.payable?.status ?? null,
      paidAt: iso(order.paidAt),
      finalConfirmedAt: iso(order.finalConfirmedAt),
      finalDecisionDeadline: iso(order.finalDecisionDeadline),
      refundAmountMinor: order.refundAmountMinor ?? null,
      refundReason: order.refundReason ?? null,
      refundRequestedAt: iso(order.refundRequestedAt),
      refundedAt: iso(order.refundedAt),
      refundTransferReference: order.refundTransferReference ?? null,
    };
  }

  /** The methods a registered provider serves now for this order's currency. */
  private paymentMethods(order: TourOrderEntity): string[] {
    if (order.payable?.status !== PayableStatus.OPEN) return [];
    return TOUR_ORDER_PAYMENT_METHODS.filter(
      (method) =>
        !!this.providers.forMethod(method, order.payable!.currencyCode),
    );
  }

  private toTraveler(order: TourOrderEntity): TravelerTourOrder {
    return {
      reference: order.reference,
      status: order.status,
      path: order.path,
      tour: this.toTour(order),
      variantLabel: order.variantLabel ?? null,
      agencyName: order.agency.name,
      travelerCount: order.travelerCount,
      travelerNote: order.travelerNote ?? null,
      amountMinor: order.amountMinor ?? null,
      currencyCode: order.currencyCode ?? null,
      ...toOrderPricing(order),
      paymentDeadline: order.paymentDeadline?.toISOString() ?? null,
      declineReason: order.declineReason ?? null,
      declineNote: order.declineNote ?? null,
      cancellationPolicy: order.cancellationPolicy,
      canCancel:
        TRAVELER_CANCELABLE_STATUSES.includes(order.status) && !order.paidAt,
      createdAt: order.created_at.toISOString(),
      confirmedAt: order.confirmedAt?.toISOString() ?? null,
      declinedAt: order.declinedAt?.toISOString() ?? null,
      canceledAt: order.canceledAt?.toISOString() ?? null,
      expiredAt: order.expiredAt?.toISOString() ?? null,
      ...this.toPayment(order),
      paymentMethods: this.paymentMethods(order),
      finalDecisionHours: FINAL_DECISION_HOURS,
    };
  }

  private toAgencySummary(order: TourOrderEntity): AgencyTourOrderSummary {
    return {
      reference: order.reference,
      status: order.status,
      path: order.path,
      tour: this.toTour(order),
      departureId: order.departure?.id ?? null,
      variantLabel: order.variantLabel ?? null,
      // Both agency reads populate the traveler.
      travelerName: order.traveler.name || null,
      travelerCount: order.travelerCount,
      heldSeats: order.heldSeats,
      amountMinor: order.amountMinor ?? null,
      currencyCode: order.currencyCode ?? null,
      ...toOrderPricing(order),
      paymentDeadline: order.paymentDeadline?.toISOString() ?? null,
      createdAt: order.created_at.toISOString(),
      ...this.toPayment(order),
      ...this.toPayout(order),
    };
  }

  private toPayout(order: TourOrderEntity): TourOrderPayout {
    return {
      payoutAmountMinor: order.payoutAmountMinor ?? null,
      payoutTransferReference: order.payoutTransferReference ?? null,
      paidOutAt: order.paidOutAt?.toISOString() ?? null,
    };
  }

  private toPayoutItem(order: TourOrderEntity): TourOrderPayoutQueueItem {
    return {
      ...this.toPayout(order),
      reference: order.reference,
      status: order.paidOutAt ? 'paid_out' : 'due',
      tour: this.toTour(order),
      agencyName: order.agency.name,
      amountMinor: order.amountMinor ?? null,
      currencyCode: order.currencyCode ?? TOUR_ORDER_CURRENCY,
      paidAt: order.paidAt?.toISOString() ?? null,
      finalConfirmedAt: order.finalConfirmedAt?.toISOString() ?? null,
      commissionBasisPoints: order.commissionBasisPoints ?? null,
      commission: partnerCommission(order),
      partnerName: order.partner?.displayName ?? null,
      paidOutBy: personName(order.paidOutBy),
    };
  }

  /** Deliberately without the traveler: no name, phone, email or note. */
  private toPartnerOrder(
    order: TourOrderEntity,
    today: Date,
  ): PartnerTourOrder {
    return {
      reference: order.reference,
      tour: {
        id: order.tour?.id ?? null,
        title: order.tour?.title ?? order.tourTitle ?? null,
      },
      createdAt: order.created_at.toISOString(),
      departureDate: order.departureDate?.toISOString() ?? null,
      travelerCount: order.travelerCount,
      status: order.status,
      commissionBasisPoints: order.commissionBasisPoints ?? 0,
      // Every row here has a partner, so this is never null.
      commission: partnerCommission(order, today)!,
    };
  }

  private toRefundItem(order: TourOrderEntity): TourOrderRefundQueueItem {
    return {
      reference: order.reference,
      status: order.status,
      tour: this.toTour(order),
      agencyName: order.agency.name,
      travelerName: order.traveler.name || null,
      contactPhone: order.contactPhone,
      amountMinor: order.refundAmountMinor ?? order.amountMinor ?? 0,
      currencyCode: order.currencyCode ?? TOUR_ORDER_CURRENCY,
      settlementId: order.settlementId ?? null,
      paidAt: order.paidAt?.toISOString() ?? null,
      refundReason: order.refundReason ?? null,
      declineReason: order.declineReason ?? null,
      declineNote: order.declineNote ?? null,
      refundRequestedAt: order.refundRequestedAt?.toISOString() ?? null,
      refundedAt: order.refundedAt?.toISOString() ?? null,
      refundTransferReference: order.refundTransferReference ?? null,
      refundedBy: personName(order.refundedBy),
    };
  }

  private insufficientSeats(remaining: number) {
    return new CodedConflictException(
      remaining === 0 ? 'tour_order.sold_out' : 'tour_order.insufficient_seats',
      remaining === 0
        ? 'This departure is sold out.'
        : `Only ${remaining} seats remain on this departure.`,
      { remaining },
    );
  }

  private notFound(reference: string) {
    return new CodedNotFoundException(
      'tour_order.not_found',
      `Booking ${reference} not found`,
      { reference },
    );
  }
}
