import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import {
  COMMISSION_BP_MAX,
  COMMISSION_BP_MIN,
  PartnerOfferIneligibility,
  PartnerOfferPolicy,
  PartnerOfferStatus,
} from '../partner-offer.constants';
import { PartnerOfferEntity } from '../partner-offer.entity';
import type { InstantCheckoutReadiness } from '../partner-offer.instant';

/** Open the offer or change its rate. */
export class PutPartnerOfferDto {
  @IsInt()
  @Min(COMMISSION_BP_MIN)
  @Max(COMMISSION_BP_MAX)
  commissionBasisPoints: number;

  /**
   * Required whenever the offer goes from missing or closed to open — opening
   * is the act that commits the agency to the cancellation policy. Ignored on a
   * rate change while already open.
   */
  @IsOptional()
  @IsBoolean()
  acceptPolicy?: boolean;
}

/** The tour's own instant-checkout choice; null follows the agency's default. */
export class SetOfferInstantCheckoutDto {
  @ValidateIf((_, value) => value !== null)
  @IsBoolean()
  instantCheckout: boolean | null;
}

/** The rate the earnings preview is computed at; defaults to the current one. */
export class PartnerOfferPreviewQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(COMMISSION_BP_MIN)
  @Max(COMMISSION_BP_MAX)
  basisPoints?: number;
}

export interface PartnerOfferView {
  status: PartnerOfferStatus;
  commissionBasisPoints: number;
  rateChangedAt: Date;
  cancellationPolicy: PartnerOfferPolicy;
  policyAcceptedAt: Date;
  openedAt: Date;
  closedAt?: Date;
  /** The tour's own instant-checkout choice; null follows the agency. */
  instantCheckout: boolean | null;
}

/** How the tour's bookings arrive, and the agency default it may follow. */
export interface OfferInstantCheckoutState extends InstantCheckoutReadiness {
  agencyDefault: boolean;
}

/**
 * What a partner would earn per traveler across the tour's price range, at
 * `basisPoints`. Server-computed so every surface floors the same way.
 */
export interface PartnerEarningsPreview {
  basisPoints: number;
  currency: string;
  from: number;
  to?: number;
}

export interface PartnerOfferState {
  offer: PartnerOfferView | null;
  /** Whether this tour can be opened (or its rate changed) right now. */
  eligibility: { eligible: boolean; reason?: PartnerOfferIneligibility };
  /** Open and eligible — what partners can actually see. */
  listedToPartners: boolean;
  preview: PartnerEarningsPreview | null;
  instantCheckout: OfferInstantCheckoutState;
}

/** The compact form each my-tours item carries. */
export interface MyTourPartnerOffer {
  status: PartnerOfferStatus;
  commissionBasisPoints: number;
}

export function toPartnerOfferView(
  offer: PartnerOfferEntity,
): PartnerOfferView {
  return {
    status: offer.status,
    commissionBasisPoints: offer.commissionBasisPoints,
    rateChangedAt: offer.rateChangedAt,
    cancellationPolicy: offer.cancellationPolicy,
    policyAcceptedAt: offer.policyAcceptedAt,
    openedAt: offer.openedAt,
    closedAt: offer.closedAt,
    instantCheckout: offer.instantCheckout,
  };
}
