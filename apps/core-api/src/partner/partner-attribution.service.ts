import { EntityManager } from '@mikro-orm/core';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomBytes, randomUUID } from 'crypto';
import { DEFAULT_LOCALE } from 'src/libs/i18n/i18n.constants';
import { PartnerOfferStatus } from 'src/partner-offer/partner-offer.constants';
import { PartnerOfferEntity } from 'src/partner-offer/partner-offer.entity';
import { listedOfferWhere } from 'src/partner-offer/partner-offer.listing';
import type { TourEntity } from 'src/tour/tour.entity';
import { PartnerAttributionEntity } from './partner-attribution.entity';
import {
  ATTRIBUTION_SECRET_MIN_LENGTH,
  isAttributionKey,
  signHandoffToken,
  verifyHandoffToken,
} from './partner-attribution.token';
import { PartnerStatus } from './partner.constants';
import { PartnerEntity } from './partner.entity';

/** How long a claim credits its partner (founder decision 2026-11-29). */
export const ATTRIBUTION_WINDOW_DAYS = 10;
export const ATTRIBUTION_WINDOW_MS = ATTRIBUTION_WINDOW_DAYS * 24 * 3600_000;

export interface ClaimOutcome {
  /** Main-site path to send the traveler to; always built here, never taken from the request. */
  path: string;
  /** Present only for a recorded claim: the cookie to set. */
  attribution?: { key: string; maxAgeMs: number };
}

export interface OrderAttribution {
  attributionId: string;
  partnerId: number;
  offerId: number;
  commissionBasisPoints: number;
}

/** The tour page on the main site, in the tour's own language (`localePrefix: 'as-needed'`). */
export function tourPath(
  tour: Pick<TourEntity, 'id' | 'contentLanguage'>,
): string {
  const prefix =
    tour.contentLanguage && tour.contentLanguage !== DEFAULT_LOCALE
      ? `/${tour.contentLanguage}`
      : '';
  return `${prefix}/tours/${tour.id}`;
}

/** The tour directory is the homepage; the site has no `/tours` listing. */
const DIRECTORY_PATH = '/';

/**
 * Partner attribution (E10-5, docs/engine/partner-sales.md §Attribution):
 * issuing the storefront's signed hand-off, turning a valid one into a
 * first-party claim, and answering at order time which partner is credited.
 */
@Injectable()
export class PartnerAttributionService {
  private readonly logger = new Logger(PartnerAttributionService.name);
  private readonly secret: string;

  constructor(
    private readonly em: EntityManager,
    configService: ConfigService,
  ) {
    const configured = configService
      .get<string>('PARTNER_ATTRIBUTION_SECRET')
      ?.trim();
    if (configured && configured.length >= ATTRIBUTION_SECRET_MIN_LENGTH) {
      this.secret = configured;
    } else if (configService.get('NODE_ENV') === 'production') {
      // Thrown while the module is built, so the API refuses to start rather
      // than issuing hand-offs nobody else can verify.
      throw new Error(
        `PARTNER_ATTRIBUTION_SECRET must be set to at least ${ATTRIBUTION_SECRET_MIN_LENGTH} characters in production.`,
      );
    } else {
      this.logger.warn(
        'PARTNER_ATTRIBUTION_SECRET is not set; using a per-process secret, so storefront hand-off links stop working on restart.',
      );
      this.secret = randomBytes(32).toString('hex');
    }
  }

  /** The storefront action's token for `offerId`, sold by `partnerId`. */
  issueToken(partnerId: number, offerId: number, now = new Date()): string {
    return signHandoffToken(this.secret, {
      p: partnerId,
      o: offerId,
      iat: Math.floor(now.getTime() / 1000),
    });
  }

  /**
   * Turn a storefront hand-off into a claim. Never throws on a bad token: the
   * traveler always lands on the tour, or on the homepage when the token names
   * nothing we can trust, and only a fully valid one records attribution.
   */
  async claim(
    token: unknown,
    previousKey: string | undefined,
    now = new Date(),
  ): Promise<ClaimOutcome> {
    const verification = verifyHandoffToken(
      this.secret,
      token,
      Math.floor(now.getTime() / 1000),
    );
    if (verification.status === 'invalid') return { path: DIRECTORY_PATH };

    const { p: partnerId, o: offerId } = verification.payload;
    const em = this.em.fork();
    const offer = await em.findOne(
      PartnerOfferEntity,
      { id: offerId },
      { populate: ['tour'] },
    );
    if (!offer) return { path: DIRECTORY_PATH };
    const path = tourPath(offer.tour);
    if (verification.status === 'expired') return { path };

    // Eligible now: an approved partner, and the offer still listed to
    // partners — the same rule the storefront used to show the tour.
    const [listed, partner] = await Promise.all([
      em.findOne(PartnerOfferEntity, {
        $and: [listedOfferWhere(), { id: offerId }],
      }),
      em.findOne(PartnerEntity, {
        id: partnerId,
        status: PartnerStatus.APPROVED,
      }),
    ]);
    if (!listed || !partner) return { path };

    const previous = isAttributionKey(previousKey)
      ? await em.findOne(PartnerAttributionEntity, { key: previousKey })
      : null;

    const attribution = em.create(PartnerAttributionEntity, {
      key: randomUUID(),
      partner,
      offer,
      tour: offer.tour,
      claimedAt: now,
      expiresAt: new Date(now.getTime() + ATTRIBUTION_WINDOW_MS),
      previous,
    });
    await em.persistAndFlush(attribution);

    return {
      path,
      attribution: { key: attribution.key, maxAgeMs: ATTRIBUTION_WINDOW_MS },
    };
  }

  /**
   * Who to credit for an order on `tourId` placed at `at`, for checkout to
   * snapshot onto the order. Coverage is any tour with an open partner offer,
   * at that ordered tour's own rate — not only the tour handed off on.
   */
  async resolveForOrder(input: {
    attributionId: string | undefined | null;
    tourId: number;
    at: Date;
  }): Promise<OrderAttribution | null> {
    if (!isAttributionKey(input.attributionId)) return null;
    const em = this.em.fork();
    const attribution = await em.findOne(
      PartnerAttributionEntity,
      { key: input.attributionId },
      { populate: ['partner'] },
    );
    if (!attribution) return null;
    if (input.at.getTime() >= attribution.expiresAt.getTime()) return null;
    if (attribution.partner.status !== PartnerStatus.APPROVED) return null;

    const offer = await em.findOne(PartnerOfferEntity, {
      tour: input.tourId,
      status: PartnerOfferStatus.OPEN,
    });
    if (!offer) return null;

    return {
      attributionId: attribution.key,
      partnerId: attribution.partner.id,
      offerId: offer.id,
      commissionBasisPoints: offer.commissionBasisPoints,
    };
  }
}
