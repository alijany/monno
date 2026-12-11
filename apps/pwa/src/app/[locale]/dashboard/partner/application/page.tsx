'use client';

import { useTranslations } from 'next-intl';
import { ApprovedPartnerPage } from '../partner.component.approved-page';
import { PartnerStatusPanel } from '../partner.component.status';

/**
 * The approved partner's application, kept for reference and reached from the
 * home page's footer (brief 053). Approved applications are not editable, so
 * there is no edit path; before approval `/dashboard/partner` shows it.
 */
export default function PartnerApplicationPage() {
  const t = useTranslations('partner.application');

  return (
    <ApprovedPartnerPage>
      {(partner) => (
        <>
          <header className="rounded-2xl border border-line bg-white p-4 lg:p-5">
            <h1 className="text-xl font-bold text-slate-900 lg:text-2xl">{t('title')}</h1>
          </header>
          <PartnerStatusPanel partner={partner} onEdit={() => undefined} />
        </>
      )}
    </ApprovedPartnerPage>
  );
}
