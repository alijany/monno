import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { PartnerSelectionEntity } from 'src/partner-selection/partner-selection.entity';
import { StorefrontPageEntity } from 'src/storefront/storefront-page.entity';
import { TourOrderStatus } from 'src/tour-order/tour-order.constants';
import { TourOrderEntity } from 'src/tour-order/tour-order.entity';

/**
 * What an approved partner has done with the approval, for the admin detail
 * page: how many tours they promote, whether their storefront is live, and the
 * bookings attributed to them.
 *
 * Counts only, read straight from the owning entities. Every one of these facts
 * has an owner elsewhere (selection, storefront, tour-order), so this composes
 * them and adds no rule — the same shape as the agency overview read model.
 */
export interface PartnerActivity {
  selectedTours: number;
  /** Absent until the partner first saves their storefront page. */
  storefront: {
    publishedAt?: Date;
    /** A saved draft newer than what visitors see. */
    hasUnpublishedChanges: boolean;
  } | null;
  orders: {
    /** Every booking attributed to the partner, whatever became of it. */
    total: number;
    paid: number;
  };
}

@Injectable()
export class PartnerActivityService {
  constructor(private readonly em: EntityManager) {}

  async forPartner(partnerId: number): Promise<PartnerActivity> {
    const em = this.em.fork();
    const [selectedTours, page, total, paid] = await Promise.all([
      em.count(PartnerSelectionEntity, { partner: partnerId }),
      em.findOne(StorefrontPageEntity, { partner: partnerId }),
      em.count(TourOrderEntity, { partner: partnerId }),
      em.count(TourOrderEntity, {
        partner: partnerId,
        status: TourOrderStatus.PAID,
      }),
    ]);

    return {
      selectedTours,
      storefront: page
        ? {
            publishedAt: page.publishedAt ?? undefined,
            // Publishing clears the draft, so any draft left is unpublished.
            hasUnpublishedChanges: !!page.draftUpdatedAt,
          }
        : null,
      orders: { total, paid },
    };
  }
}
