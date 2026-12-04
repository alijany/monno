import { useFormatter, useTranslations } from 'next-intl';
import type { HotelPinEvidence, NamadOfficial } from './hotels.namad.types';

export function NamadEvidence({ official }: { official: NamadOfficial }) {
  const t = useTranslations('dashboard.hotels.namad');
  const format = useFormatter();
  const { row, parent, child } = official;
  const values = {
    name: row.title,
    nameEn: row.titleEn,
    code: row.code,
    rowId: row.id,
    parent: t('scope', { label: parent.label, id: parent.id ?? '–', level: t(`levels.${parent.level}`) }),
    child: t('scope', { label: child.label, id: child.id ?? '–', level: t(`levels.${child.level}`) }),
    locality: [row.provinceTitle, row.cityTitle].filter(Boolean).join(' / '),
    address: row.addr,
    phone: row.tel,
    website: row.webSite,
    type: row.eghamatTypeTitle,
    grade: [typeof row.star === 'number' ? format.number(row.star) : row.star, row.degreeTitle].filter(Boolean).join(' / '),
    activity: row.stActivityTitle || (row.stActivity == null ? undefined : String(row.stActivity)),
    rawPin: row.map,
    observedAt: format.dateTime(new Date(official.observedAt), 'short'),
  };
  return (
    <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
      {Object.entries(values).map(([field, value]) => (
        <div key={field} className="min-w-0">
          <dt className="text-xs text-slate-500">{t(`evidence.${field as keyof typeof values}`)}</dt>
          <dd className="wrap-break-word text-slate-800" dir="auto">{value || '–'}</dd>
        </div>
      ))}
    </dl>
  );
}

export function PinEvidence({ evidence }: { evidence: HotelPinEvidence }) {
  const t = useTranslations('dashboard.hotels.namad');
  return (
    <div className="space-y-1 text-sm text-slate-700">
      <p>{t(`pinSources.${evidence.source}`)} · {t(`precisions.${evidence.precision}`)} · {t(`pinStates.${evidence.reviewState}`)}</p>
      {evidence.reference && <p className="wrap-break-word" dir="auto">{evidence.reference}</p>}
      {evidence.comparison && <p dir="auto">{evidence.comparison}</p>}
      {evidence.source === 'osm' && (
        <a className="underline" href="https://www.openstreetmap.org/copyright">{t('osmAttribution')}</a>
      )}
    </div>
  );
}
