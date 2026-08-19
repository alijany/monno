'use client';

import { Button, Input } from '@/ui/atoms';
import { IconDeviceFloppy, IconPlus, IconTrash, IconX } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useUpdateTour } from './tours.api';
import { CreateTourVariantDto, Tour, TourVariant } from './tours.types';

interface EditRow extends CreateTourVariantDto {
  key: number;
}

let editRowKeySeq = 0;

function toEditRows(variants: TourVariant[]): EditRow[] {
  return variants
    .slice()
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
    .map((v) => ({
      key: editRowKeySeq++,
      hotelName: v.hotelName,
      hotelStars: v.hotelStars,
      roomBasis: v.roomBasis,
      priceAmount: v.priceAmount,
    }));
}

interface VariantEditorProps {
  tour: Tour;
  /** `changed` tells the caller whether to refresh the tour list. */
  onDone: (changed: boolean) => void;
}

/**
 * Full-replace editor for a tour's hotel options (M2.5). The backend has no
 * per-variant PATCH — editing sends the whole variant set back
 * (`useUpdateTour`), so this form always starts from every current row, not
 * just the one being touched.
 */
export function VariantEditor({ tour, onDone }: VariantEditorProps) {
  const t = useTranslations('dashboard.tours.variantEditor');
  const tVariant = useTranslations('dashboard.tours.variantFields');
  const updateTour = useUpdateTour(tour.id);
  const [rows, setRows] = useState<EditRow[]>(() =>
    toEditRows(tour.variants ?? []),
  );
  const [hint, setHint] = useState<string | undefined>();

  const addRow = () => setRows((r) => [...r, { key: editRowKeySeq++ }]);
  const removeRow = (key: number) =>
    setRows((r) => r.filter((row) => row.key !== key));
  const updateRow = (key: number, patch: Partial<CreateTourVariantDto>) =>
    setRows((r) => r.map((row) => (row.key === key ? { ...row, ...patch } : row)));

  const save = async () => {
    setHint(undefined);
    const variants: CreateTourVariantDto[] = rows
      .filter((r) => r.hotelName?.trim())
      .map((r) => ({
        hotelName: r.hotelName?.trim(),
        hotelStars: r.hotelStars ? Number(r.hotelStars) : undefined,
        roomBasis: r.roomBasis?.trim() || undefined,
        priceAmount: r.priceAmount ? Number(r.priceAmount) : undefined,
      }));
    try {
      await updateTour.submit({ variants });
      onDone(true);
    } catch {
      setHint(t('saveError'));
    }
  };

  return (
    <div className="flex flex-col gap-2 p-3">
      {rows.map((row) => (
        <div
          key={row.key}
          className="grid grid-cols-1 lg:grid-cols-[2fr_1fr_1fr_1fr_auto] gap-2 items-end"
        >
          <Input
            label={tVariant('hotelName')}
            value={row.hotelName ?? ''}
            onChange={(e) => updateRow(row.key, { hotelName: e.target.value })}
          />
          <Input
            label={tVariant('stars')}
            type="number"
            dir="ltr"
            value={row.hotelStars ?? ''}
            onChange={(e) =>
              updateRow(row.key, {
                hotelStars: e.target.value ? Number(e.target.value) : undefined,
              })
            }
          />
          <Input
            label={tVariant('roomType')}
            value={row.roomBasis ?? ''}
            onChange={(e) => updateRow(row.key, { roomBasis: e.target.value })}
            placeholder={tVariant('roomTypePlaceholder')}
          />
          <Input
            label={tVariant('price')}
            type="number"
            dir="ltr"
            value={row.priceAmount ?? ''}
            onChange={(e) =>
              updateRow(row.key, {
                priceAmount: e.target.value ? Number(e.target.value) : undefined,
              })
            }
          />
          <Button
            variant="ghost"
            size="sm"
            className="text-rose-500 hover:text-rose-600"
            onClick={() => removeRow(row.key)}
          >
            <IconTrash className="size-4" />
          </Button>
        </div>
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
