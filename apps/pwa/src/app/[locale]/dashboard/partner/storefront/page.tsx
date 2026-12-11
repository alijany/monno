'use client';

import { useTranslations } from 'next-intl';
import { ApprovedPartnerPage } from '../partner.component.approved-page';
import { StorefrontTours } from '../partner.component.selection';
import { StorefrontHeader } from '../partner.component.storefront';
import { StorefrontDesign } from '../partner.component.storefront-design';

/**
 * Everything about the storefront on one page (brief 053): its address, the
 * tours it lists in their order, then how it looks (E10-6).
 */
export default function PartnerStorefrontPage() {
  const tRoutes = useTranslations('dashboard.routes');

  return (
    <ApprovedPartnerPage>
      {(partner) => (
        <>
          <StorefrontHeader
            slug={partner.slug}
            displayName={partner.displayName}
            title={tRoutes('storefront')}
            secondary="view"
          />
          <StorefrontTours slug={partner.slug} />
          <StorefrontDesign />
        </>
      )}
    </ApprovedPartnerPage>
  );
}
