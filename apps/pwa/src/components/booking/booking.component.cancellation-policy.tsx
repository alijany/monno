import { cn } from '@/libs/style/style.util.helpers';
import { useTranslations } from 'next-intl';

const POLICY_ROWS = ['month', 'days21', 'hours72', 'late'] as const;

/**
 * The standard package cancellation table (`standard_package_v1`), whose text
 * is `partnerOffer.policy.standard_package_v1`. The order snapshots the policy
 * id, so this renders the policy the traveler accepted.
 */
export function CancellationPolicy({ className }: { className?: string }) {
  const t = useTranslations('partnerOffer.policy.standard_package_v1');

  return (
    <section className={cn('flex flex-col gap-2', className)}>
      <h2 className="text-[15px] font-bold text-slate-900">{t('title')}</h2>
      <p className="text-[13px] leading-relaxed text-slate-600">{t('intro')}</p>
      <div className="overflow-x-auto rounded-xl border border-line">
        <table className="w-full text-start text-[12px]">
          <thead className="bg-slate-50 text-slate-500">
            <tr>
              <th scope="col" className="px-3 py-2 text-start font-medium">{t('columns.when')}</th>
              <th scope="col" className="px-3 py-2 text-end font-medium">{t('columns.penalty')}</th>
              <th scope="col" className="px-3 py-2 text-end font-medium">{t('columns.refund')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line text-slate-700">
            {POLICY_ROWS.map((row) => (
              <tr key={row}>
                <td className="px-3 py-2">{t(`rows.${row}.when`)}</td>
                <td className="whitespace-nowrap px-3 py-2 text-end">{t(`rows.${row}.penalty`)}</td>
                <td className="whitespace-nowrap px-3 py-2 text-end">{t(`rows.${row}.refund`)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
