'use client';

import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { Button } from '@/ui/atoms';
import { IconDeviceFloppy, IconPlus, IconX } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useUpdateTour } from './tours.api';
import {
  emptyVariantDraft,
  toVariantDrafts,
  toVariantDtos,
  VariantDraft,
  VariantRowFields,
} from './tours.component.variant-row';
import { Tour } from './tours.types';

interface VariantEditorProps {
  tour: Tour;
  /** `changed` tells the caller whether to refresh the tour list. */
  onDone: (changed: boolean) => void;
}

/**
 * Full-replace editor for a tour's hotel options (M2.5). The backend has no
 * per-variant PATCH — editing sends the whole variant set back
 * (`useUpdateTour`), so this form always starts from every current row, not
 * just the one being touched. Each row carries its hotel link back too, so a
 * price correction never drops one.
 */
export function VariantEditor({ tour, onDone }: VariantEditorProps) {
  const t = useTranslations('dashboard.tours.variantEditor');
  const tVariant = useTranslations('dashboard.tours.variantFields');
  const updateTour = useUpdateTour(tour.id);
  const errorMessage = useApiErrorMessage();
  const [rows, setRows] = useState<VariantDraft[]>(() =>
    toVariantDrafts(tour.variants ?? []),
  );
  const [hint, setHint] = useState<string | undefined>();

  const addRow = () => setRows((r) => [...r, emptyVariantDraft()]);
  const removeRow = (key: number) =>
    setRows((r) => r.filter((row) => row.key !== key));
  const updateRow = (key: number, patch: Partial<VariantDraft>) =>
    setRows((r) => r.map((row) => (row.key === key ? { ...row, ...patch } : row)));

  const save = async () => {
    setHint(undefined);
    try {
      await updateTour.submit({ variants: toVariantDtos(rows) });
      onDone(true);
    } catch (caught) {
      setHint(errorMessage(caught, t('saveError')));
    }
  };

  return (
    <div className="flex flex-col gap-3 p-3">
      {rows.map((row) => (
        <VariantRowFields
          key={row.key}
          row={row}
          agencyId={tour.agency.id}
          destinationCityId={tour.destinationCity?.id}
          onChange={(patch) => updateRow(row.key, patch)}
          onRemove={() => removeRow(row.key)}
        />
      ))}

      <div className="flex items-center justify-between pt-1">
        <Button variant="outline" size="sm" onClick={addRow}>
          <IconPlus className="size-4 ml-1" />
          {tVariant('addHotel')}
        </Button>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => onDone(false)}>
            <IconX className="size-4 ml-1" />
            {t('cancel')}
          </Button>
          <Button size="sm" onClick={save} disabled={updateTour.isLoading}>
            <IconDeviceFloppy className="size-4 ml-1" />
            {updateTour.isLoading ? t('saving') : t('save')}
          </Button>
        </div>
      </div>

      {hint && <div className="text-[12px] text-rose-500">{hint}</div>}
    </div>
  );
}
