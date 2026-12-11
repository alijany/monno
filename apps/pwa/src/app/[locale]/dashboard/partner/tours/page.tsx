'use client';

import { ApprovedPartnerPage } from '../partner.component.approved-page';
import { PartnerOffers } from '../partner.component.offers';

/** The tours agencies have opened to partners (E10-3, brief 053). */
export default function PartnerToursPage() {
  return (
    <ApprovedPartnerPage>
      {(partner) => <PartnerOffers slug={partner.slug} />}
    </ApprovedPartnerPage>
  );
}
