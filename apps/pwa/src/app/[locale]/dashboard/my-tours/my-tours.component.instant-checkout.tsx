'use client';

import { ChoiceCards } from '@/components/pricing-settings/pricing-settings.component.fields';
import { Link } from '@/i18n/i18n.navigation';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { cn } from '@/libs/style/style.util.helpers';
import {
  IconAlertTriangle,
  IconBolt,
  IconMessage2Dollar,
} from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { toast } from 'react-toastify';
import { usePartnerOffer, useSetOfferInstantCheckout } from './my-tours.api';
import { FORM_STEP, MyTourFormStep } from './my-tours.component.form-modal';
import {
  InstantCheckoutBlocker,
  InstantCheckoutState,
  MyTour,
} from './my-tours.types';

type Choice = 'default' | 'instant' | 'quote';

const LINK =
  'font-medium text-primary-700 underline decoration-primary-200 underline-offset-4 hover:decoration-primary-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary';

/**
 * How this tour's bookings arrive (docs/engine/partner-sales.md §Bookings):
 * whether travelers pay at once and, when instant checkout is on but some
 * choices still need a quote, which reason and where to fix it. The owner
 * picks the tour's own setting here or leaves it on the agency default. The
 * setting lives on the partner offer, so the panel shows once the tour has
 * been opened to partners.
 */
export function InstantCheckoutPanel({
  tour,
  canManage,
  onEdit,
}: {
  tour: MyTour;
  canManage: boolean;
  /** Opens the tour form; absent when the agency cannot edit the tour. */
  onEdit?: (step: MyTourFormStep) => void;
}) {
  const t = useTranslations('dashboard.myTours.detail.instant');
  const tSections = useTranslations('dashboard.myTours.detail.sections');
  const errorMessage = useApiErrorMessage();
  const { data: state } = usePartnerOffer(tour.id);
  const { submit, isLoading } = useSetOfferInstantCheckout(tour.id);

  const offer = state?.offer;
  if (!state || !offer) return null;
  const instant = state.instantCheckout;
  const choice: Choice =
    offer.instantCheckout == null
      ? 'default'
      : offer.instantCheckout
        ? 'instant'
        : 'quote';
  const pathLabel = (on: boolean) => t(on ? 'choice.instant' : 'choice.quote');

  const save = async (next: Choice) => {
    try {
      await submit({
        instantCheckout: next === 'default' ? null : next === 'instant',
      });
      toast.success(t('saved'));
    } catch (error) {
      toast.error(errorMessage(error, t('saveError')));
    }
  };

  return (
    <section className="rounded-2xl border border-line bg-white p-4 lg:p-5">
      <h2 className="mb-3 text-sm font-semibold text-slate-900">
        {tSections('instant')}
      </h2>

      <Status state={instant} />

      {instant.on && instant.blockers.length > 0 && (
        <ul className="mt-2 space-y-2">
          {instant.blockers.map((blocker) => (
            <li
              key={blocker}
              className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-[12px] leading-5 text-amber-900"
            >
              <IconAlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span className="min-w-0">
                {t(`blockers.${blocker}`)}{' '}
                <BlockerFix blocker={blocker} tour={tour} onEdit={onEdit} />
              </span>
            </li>
          ))}
        </ul>
      )}

      {instant.on && instant.payable > 0 && (
        <p className="mt-2 text-[12px] leading-5 text-slate-500">{t('seatsNote')}</p>
      )}

      <div className="mt-4 border-t border-line pt-4">
        {canManage ? (
          <ChoiceCards<Choice>
            legend={t('legend')}
            value={choice}
            disabled={isLoading}
            onChange={save}
            options={[
              {
                value: 'default',
                title: t('choice.default'),
                body: t('choice.defaultNow', {
                  path: pathLabel(instant.agencyDefault),
                }),
              },
              { value: 'instant', title: t('choice.instant') },
              { value: 'quote', title: t('choice.quote') },
            ]}
          />
        ) : (
          <p className="text-[12px] leading-5 text-slate-500">{t('ownerOnly')}</p>
        )}
        <p className="mt-2 text-[12px] leading-5">
          <Link href="/dashboard/bookings" className={LINK}>
            {t('changeDefault')}
          </Link>
        </p>
      </div>
    </section>
  );
}

/** The one-line answer: are this tour's bookings paid at once? */
function Status({ state }: { state: InstantCheckoutState }) {
  const t = useTranslations('dashboard.myTours.detail.instant.status');
  const format = useFormatter();
  const all = state.on && state.payable === state.choices;
  const some = state.on && state.payable > 0 && !all;
  const key = !state.on ? 'off' : all ? 'all' : some ? 'some' : 'none';
  const Icon = all || some ? IconBolt : IconMessage2Dollar;

  return (
    <div className="flex items-start gap-3">
      <span
        className={cn(
          'flex size-9 shrink-0 items-center justify-center rounded-xl',
          all
            ? 'bg-emerald-50 text-emerald-700'
            : some
              ? 'bg-amber-50 text-amber-700'
              : 'bg-slate-100 text-slate-600',
        )}
        aria-hidden
      >
        <Icon className="size-5" />
      </span>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-slate-900">
          {t(key, {
            payable: format.number(state.payable),
            choices: format.number(state.choices),
          })}
        </p>
        <p className="mt-0.5 text-[13px] leading-6 text-slate-600">
          {t(`${key}Body`)}
        </p>
      </div>
    </div>
  );
}

/**
 * Where a blocker is fixed. A hand-entered tour's price is fixed in its form;
 * a crawled tour's on the agency's own site, except an unstated basis, which
 * the agency default answers. A missing rate and a filled date have nothing
 * to fix here.
 */
function BlockerFix({
  blocker,
  tour,
  onEdit,
}: {
  blocker: InstantCheckoutBlocker;
  tour: MyTour;
  onEdit?: (step: MyTourFormStep) => void;
}) {
  const t = useTranslations('dashboard.myTours.detail.instant');
  if (blocker !== 'basis' && blocker !== 'price') return null;

  if (tour.canEditContent) {
    return onEdit ? (
      <button
        type="button"
        onClick={() => onEdit(FORM_STEP.package)}
        className={cn(LINK, 'rounded')}
      >
        {t('fixEdit')}
      </button>
    ) : null;
  }
  return blocker === 'basis' ? (
    <Link href="/dashboard/agency/website" className={LINK}>
      {t('fixWebsite')}
    </Link>
  ) : (
    <span>{t('crawledNote')}</span>
  );
}
