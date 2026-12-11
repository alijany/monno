'use client';

import {
  SetupChecklist,
  SetupStep,
} from '@/components/dashboard/dashboard.component.setup-checklist';
import { Link } from '@/i18n/i18n.navigation';
import { DataView } from '@/ui/molecules';
import { useTranslations } from 'next-intl';
import { ReactNode } from 'react';
import { usePartnerOrders, usePartnerSelections } from './partner.api';
import { EarningsTotals, OrderRow } from './partner.component.orders';
import {
  ShareStorefrontButton,
  StorefrontHeader,
  storefrontHost,
} from './partner.component.storefront';
import { useLinkShared } from './partner.store.shared-link';
import { MyPartner } from './partner.types';

const RECENT_SALES = 3;

/**
 * The approved partner's front door (brief 053), answering what they come
 * back for: my link, what I have earned, and what to do next. Each section is
 * its own request with its own `DataView`, so one failure replaces only that
 * section. The header's Share is the page's only filled button.
 */
export function PartnerHome({ partner }: { partner: MyPartner }) {
  const t = useTranslations('partner.home');
  const tApplication = useTranslations('partner.application');
  // Page 1 of the sales list: the same request, and cache, as the sales page.
  const orders = usePartnerOrders(1);

  return (
    <>
      <StorefrontHeader
        slug={partner.slug}
        displayName={partner.displayName}
        title={partner.displayName}
        secondary="design"
      />

      <DataView
        data={orders.data}
        error={orders.error}
        isLoading={orders.isLoading}
        onRetry={orders.refresh}
        errorTitle={t('salesError')}
        variant="inline"
        // Empty before the first sale; hidden so it adds no gap to the stack.
        className="flex flex-col gap-4 empty:hidden"
      >
        {/* Nothing to report before the first attributed order; the start
            guide below says that is where sales will appear. */}
        {orders.data && orders.data.total > 0 && (
          <>
            <HomeSection title={t('earningsTitle')}>
              <EarningsTotals totals={orders.data.totals} />
            </HomeSection>
            <HomeSection title={t('recentTitle')} flush>
              <ul className="divide-y divide-line">
                {orders.data.items.slice(0, RECENT_SALES).map((order) => (
                  <OrderRow key={order.reference} order={order} compact />
                ))}
              </ul>
            </HomeSection>
          </>
        )}
      </DataView>

      <StartGuide partner={partner} />

      <div className="flex justify-center pb-2">
        <Link
          href="/dashboard/partner/application"
          className="inline-flex min-h-11 items-center rounded-lg px-3 text-[13px] font-medium text-slate-500 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {tApplication('title')}
        </Link>
      </div>
    </>
  );
}

/** A home panel with its heading and the way to the full sales page. */
function HomeSection({
  title,
  flush = false,
  children,
}: {
  title: string;
  /** Lets a row list run to the panel's edges, as list shells do. */
  flush?: boolean;
  children: ReactNode;
}) {
  const t = useTranslations('partner.home');
  return (
    <section className="overflow-hidden rounded-2xl border border-line bg-white">
      <div className="flex items-center justify-between gap-2 px-4 pt-3 lg:px-5">
        <h2 className="text-[15px] font-bold text-slate-900">{title}</h2>
        <Link
          href="/dashboard/partner/sales"
          className="inline-flex min-h-11 items-center rounded-lg px-2 text-[13px] font-semibold text-primary-700 hover:bg-primary-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {t('allSales')}
        </Link>
      </div>
      <div className={flush ? 'border-t border-line' : 'px-4 pb-4 lg:px-5 lg:pb-5'}>
        {children}
      </div>
    </section>
  );
}

/**
 * Three steps from approval to a first sale, shown until all are done. Every
 * step can be completed (e4-agency-shell §2.3): the share step is offered only
 * when storefronts are configured, since otherwise there is no link to share.
 * Its buttons are never filled — the header owns the page's primary action.
 */
function StartGuide({ partner }: { partner: MyPartner }) {
  const t = useTranslations('partner.home.guide');
  const selections = usePartnerSelections();
  const orders = usePartnerOrders(1);
  const shared = useLinkShared(partner.slug);
  const canShare = !!storefrontHost(partner.slug);

  const data =
    selections.data && orders.data
      ? {
          hasTour: selections.data.items.length > 0,
          hasSale: orders.data.total > 0,
        }
      : undefined;

  return (
    <DataView
      data={data}
      error={selections.error ?? orders.error}
      isLoading={selections.isLoading || orders.isLoading}
      onRetry={() => {
        selections.refresh();
        orders.refresh();
      }}
      errorTitle={t('error')}
      variant="inline"
    >
      {data && (
        <GuideSteps
          partner={partner}
          hasTour={data.hasTour}
          hasSale={data.hasSale}
          // A sale proves a link went out, even from another device.
          hasShared={shared || data.hasSale}
          canShare={canShare}
        />
      )}
    </DataView>
  );
}

function GuideSteps({
  partner,
  hasTour,
  hasSale,
  hasShared,
  canShare,
}: {
  partner: MyPartner;
  hasTour: boolean;
  hasSale: boolean;
  hasShared: boolean;
  canShare: boolean;
}) {
  const t = useTranslations('partner.home.guide');

  const steps: SetupStep[] = [
    {
      id: 'add-tour',
      title: t('addTour.title'),
      description: t('addTour.description'),
      done: hasTour,
      href: hasTour ? undefined : '/dashboard/partner/tours',
      actionLabel: t('addTour.action'),
    },
  ];
  if (canShare) {
    steps.push({
      id: 'share',
      title: t('share.title'),
      description: t('share.description'),
      done: hasShared,
      action: hasShared ? undefined : (
        <ShareStorefrontButton
          slug={partner.slug}
          displayName={partner.displayName}
          variant="outline"
          size="sm"
        />
      ),
    });
  }
  steps.push({
    id: 'first-sale',
    title: t('firstSale.title'),
    description: t('firstSale.description'),
    done: hasSale,
  });

  if (steps.every((step) => step.done)) return null;
  return <SetupChecklist steps={steps} title={t('title')} secondaryActions />;
}
