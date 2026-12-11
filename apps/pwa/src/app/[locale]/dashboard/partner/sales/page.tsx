'use client';

import { ApprovedPartnerPage } from '../partner.component.approved-page';
import { PartnerSales } from '../partner.component.orders';

/** Bookings attributed to the partner and their commission (E10-9, brief 053). */
export default function PartnerSalesPage() {
  return <ApprovedPartnerPage>{() => <PartnerSales />}</ApprovedPartnerPage>;
}
