'use client';

import { HotelPicker } from '@/components/hotels/hotels.component.hotel-picker';
import {
  addOnPayload,
  NO_ADD_ON,
  PriceAddOn,
  PriceCurrencyFields,
} from '@/components/tour-price/tour-price.component.currency-fields';
import { CatalogHotel } from '@/libs/hotels/hotels.types';
import { Button, Input } from '@/ui/atoms';
import { IconTrash } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { CreateTourVariantDto, TourVariant } from './tours.types';

/** One hotel option while an admin edits it; `key` only renders the list. */
export interface VariantDraft {
  key: number;
  /** The catalog hotel this option offers, when one is selected. */
  hotel: CatalogHotel | null;
  /** The option's saved text; a new selection's is decided by the server. */
  hotelName: string;
  hotelStars?: number;
  roomBasis?: string;
  priceAmount?: number;
  priceCurrency: string;
  priceAddOn: PriceAddOn;
}

let draftKeySeq = 0;

export const emptyVariantDraft = (): VariantDraft => ({
  key: draftKeySeq++,
  hotel: null,
  hotelName: '',
  priceCurrency: 'IRT',
  priceAddOn: NO_ADD_ON,
});

export const toVariantDrafts = (variants: TourVariant[]): VariantDraft[] =>
  variants
    .slice()
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
    .map((variant) => ({
      key: draftKeySeq++,
      hotel: variant.hotel ?? null,
      hotelName: variant.hotelName ?? '',
      hotelStars: variant.hotelStars,
      roomBasis: variant.roomBasis,
      priceAmount: variant.priceAmount,
      priceCurrency: variant.priceCurrency || 'IRT',
      priceAddOn: variant.priceAddOnCurrency
        ? {
            amount: variant.priceAddOnAmount ?? null,
            currency: variant.priceAddOnCurrency,
          }
        : NO_ADD_ON,
    }));

/**
 * The rows worth saving, as the API takes them. A row is a real option once
 * it names a hotel or a room type — the agency form's rule.
 */
export const toVariantDtos = (rows: VariantDraft[]): CreateTourVariantDto[] =>
  rows
    .filter(
      (row) => !!row.hotel || !!row.hotelName.trim() || !!row.roomBasis?.trim(),
    )
    .map((row) => ({
      hotelId: row.hotel?.id,
      hotelName: row.hotelName.trim() || undefined,
      hotelStars: row.hotelStars,
      roomBasis: row.roomBasis?.trim() || undefined,
      priceAmount: row.priceAmount,
      priceCurrency: row.priceCurrency,
      // An add-on without a price to add to would be a price nobody stated.
      ...addOnPayload(row.priceAmount != null ? row.priceAddOn : NO_ADD_ON),
    }));

/**
 * One option on the admin tour forms. The hotel comes from the shared
 * catalog, searched as the tour's agency would search it, so an admin saves
 * the same hotel links the agency's own form would.
 */
export function VariantRowFields({
  row,
  agencyId,
  destinationCityId,
  onChange,
  onRemove,
}: {
  row: VariantDraft;
  /** The tour's agency; until it is chosen only approved hotels are offered. */
  agencyId?: number;
  destinationCityId?: number;
  onChange: (patch: Partial<VariantDraft>) => void;
  onRemove: () => void;
}) {
  const tVariant = useTranslations('dashboard.tours.variantFields');
  const toNumber = (value: string) => (value ? Number(value) : undefined);

  return (
    <div className="flex flex-col gap-2 border-t border-slate-100 pt-3 first:border-t-0 first:pt-0">
      <HotelPicker
        scope={{ kind: 'admin', agencyId }}
        inputId={`tour-variant-${row.key}-hotel`}
        label={tVariant('hotelName')}
        hotel={row.hotel}
        savedName={row.hotelName}
        destinationCityId={destinationCityId}
        onChange={(hotel) =>
          onChange({
            hotel,
            hotelName: hotel?.name ?? '',
            hotelStars: hotel?.stars ?? row.hotelStars,
          })
        }
      />
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_1fr_1fr_auto] gap-2 items-end">
        <Input
          packageId={`tour-variant-${row.key}-stars`}
          label={tVariant('stars')}
          type="number"
          min={1}
          max={5}
          dir="ltr"
          value={row.hotelStars ?? ''}
          onChange={(e) => onChange({ hotelStars: toNumber(e.target.value) })}
        />
        <Input
          packageId={`tour-variant-${row.key}-room`}
          label={tVariant('roomType')}
          value={row.roomBasis ?? ''}
          onChange={(e) => onChange({ roomBasis: e.target.value })}
          placeholder={tVariant('roomTypePlaceholder')}
        />
        <Input
          packageId={`tour-variant-${row.key}-price`}
          label={tVariant('price')}
          type="number"
          dir="ltr"
          value={row.priceAmount ?? ''}
          onChange={(e) => onChange({ priceAmount: toNumber(e.target.value) })}
        />
        <Button
          variant="ghost"
          size="sm"
          className="text-rose-500 hover:text-rose-600"
          aria-label={tVariant('remove')}
          onClick={onRemove}
        >
          <IconTrash className="size-4" />
        </Button>
      </div>
      <PriceCurrencyFields
        idPrefix={`tour-variant-${row.key}-price`}
        currency={row.priceCurrency}
        addOn={row.priceAddOn}
        onChange={({ currency, addOn }) =>
          onChange({ priceCurrency: currency, priceAddOn: addOn })
        }
      />
    </div>
  );
}
