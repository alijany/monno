'use client';

import { CitySelect } from '@/components/locations/locations.component.city-select';
import {
  addOnPayload,
  NO_ADD_ON,
  PriceAddOn,
  PriceCurrencyFields,
} from '@/components/tour-price/tour-price.component.currency-fields';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { LocationCity } from '@/libs/locations/locations.types';
import { Button, Input } from '@/ui/atoms';
import { Modal } from '@/ui/atoms/ui.modal';
import { IconPlus, IconX } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useAgencies, useCreateTour } from './tours.api';
import {
  emptyVariantDraft,
  toVariantDtos,
  VariantDraft,
  VariantRowFields,
} from './tours.component.variant-row';
import { CreateTourDto, TourCapacityStatus } from './tours.types';

interface CreateTourModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated?: () => void;
}

const selectClass =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-200';

/** Manual tour entry (E1-6 groundwork). Empty fields stay the "unknown" copy. */
export function CreateTourModal({
  isOpen,
  onClose,
  onCreated,
}: CreateTourModalProps) {
  const t = useTranslations('dashboard.tours.createModal');
  const tVariant = useTranslations('dashboard.tours.variantFields');
  const tCapacity = useTranslations('dashboard.tours.capacity');
  const { data: agencies } = useAgencies();
  const createTour = useCreateTour();
  const errorMessage = useApiErrorMessage();

  const [agencyId, setAgencyId] = useState('');
  const [title, setTitle] = useState('');
  const [destinationCity, setDestinationCity] = useState<LocationCity | null>(
    null,
  );
  const [originCity, setOriginCity] = useState<LocationCity | null>(null);
  const [nights, setNights] = useState('');
  const [departureDate, setDepartureDate] = useState('');
  const [returnDate, setReturnDate] = useState('');
  const [priceAmount, setPriceAmount] = useState('');
  const [priceCurrency, setPriceCurrency] = useState('IRT');
  const [priceAddOn, setPriceAddOn] = useState<PriceAddOn>(NO_ADD_ON);
  const [capacityStatus, setCapacityStatus] =
    useState<TourCapacityStatus>('available');
  const [variants, setVariants] = useState<VariantDraft[]>([]);
  const [hint, setHint] = useState<string | undefined>();

  const addVariant = () => setVariants((v) => [...v, emptyVariantDraft()]);
  const removeVariant = (key: number) =>
    setVariants((v) => v.filter((row) => row.key !== key));
  const updateVariant = (key: number, patch: Partial<VariantDraft>) =>
    setVariants((v) =>
      v.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    );

  /**
   * A pending proposal is selectable only on its own agency's tours, so
   * choosing another agency drops it from the options that held it.
   */
  const chooseAgency = (next: string) => {
    setAgencyId(next);
    setVariants((rows) =>
      rows.map((row) =>
        row.hotel?.status === 'pending'
          ? { ...row, hotel: null, hotelName: '' }
          : row,
      ),
    );
  };

  const submit = async () => {
    if (!agencyId) {
      setHint(t('agencyRequired'));
      return;
    }
    const variantDtos = toVariantDtos(variants);
    const dto: CreateTourDto = {
      agencyId: Number(agencyId),
      title: title.trim() || undefined,
      // Send the id, plus the display name so the tour still reads correctly
      // wherever the raw text is shown.
      destinationCityId: destinationCity?.id,
      destination: destinationCity
        ? (destinationCity.nameFa ?? destinationCity.nameEn)
        : undefined,
      originCityId: originCity?.id,
      origin: originCity
        ? (originCity.nameFa ?? originCity.nameEn)
        : undefined,
      nights: nights ? Number(nights) : undefined,
      departureDate: departureDate
        ? new Date(departureDate).toISOString()
        : undefined,
      returnDate: returnDate ? new Date(returnDate).toISOString() : undefined,
      priceAmount: priceAmount ? Number(priceAmount) : undefined,
      // Options carry their own currencies; the tour's price is derived from them.
      ...(variantDtos.length
        ? {}
        : {
            priceCurrency,
            ...addOnPayload(priceAmount ? priceAddOn : NO_ADD_ON),
          }),
      capacityStatus,
      variants: variantDtos.length ? variantDtos : undefined,
    };
    try {
      await createTour.submit(dto);
      onCreated?.();
      onClose();
    } catch (caught) {
      setHint(errorMessage(caught, t('submitError')));
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      className="lg:min-w-[560px] flex flex-col overflow-hidden bg-white"
    >
      <div className="p-6 flex flex-col gap-4 overflow-auto">
        <div className="flex justify-between items-center">
          <div className="font-bold text-lg text-slate-700">{t('title')}</div>
          <Button variant="outline" className="!px-2" onClick={onClose}>
            <IconX className="size-4" />
          </Button>
        </div>

        <div>
          <div className="text-sm text-slate-500 mb-1">{t('agencyLabel')}</div>
          <select
            className={selectClass}
            value={agencyId}
            onChange={(e) => chooseAgency(e.target.value)}
          >
            <option value="">{t('agencyPlaceholder')}</option>
            {agencies?.items?.map((agency) => (
              <option key={agency.id} value={agency.id}>
                {agency.name}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <Input
            label={t('titleLabel')}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t('titlePlaceholder')}
          />
          <div className="w-full">
            <label className="mb-2 flex items-center gap-2 font-medium text-slate-700">
              {t('destinationLabel')}
            </label>
            <CitySelect
              value={destinationCity}
              onChange={setDestinationCity}
              placeholder={t('destinationPlaceholder')}
            />
          </div>
          <div className="w-full">
            <label className="mb-2 flex items-center gap-2 font-medium text-slate-700">
              {t('originLabel')}
            </label>
            <CitySelect
              value={originCity}
              onChange={setOriginCity}
              placeholder={t('originPlaceholder')}
            />
          </div>
          <Input
            label={t('nightsLabel')}
            type="number"
            value={nights}
            onChange={(e) => setNights(e.target.value)}
            dir="ltr"
          />
          <Input
            label={
              variants.length ? t('priceLabelWithVariants') : t('priceLabel')
            }
            type="number"
            value={priceAmount}
            onChange={(e) => setPriceAmount(e.target.value)}
            dir="ltr"
            disabled={variants.length > 0}
          />
          <Input
            label={t('departureLabel')}
            type="date"
            value={departureDate}
            onChange={(e) => setDepartureDate(e.target.value)}
            dir="ltr"
          />
          <Input
            label={t('returnLabel')}
            type="date"
            value={returnDate}
            onChange={(e) => setReturnDate(e.target.value)}
            dir="ltr"
          />
        </div>

        {variants.length === 0 && (
          <PriceCurrencyFields
            idPrefix="tour-create-price"
            currency={priceCurrency}
            addOn={priceAddOn}
            onChange={({ currency, addOn }) => {
              setPriceCurrency(currency);
              setPriceAddOn(addOn);
            }}
          />
        )}

        <div className="rounded-xl border border-slate-100 p-3 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium text-slate-700">
                {t('variantsTitle')}
              </div>
              <div className="text-[11px] text-slate-400">
                {t('variantsHelp')}
              </div>
            </div>
            <Button variant="outline" size="sm" onClick={addVariant}>
              <IconPlus className="size-4 ml-1" />
              {tVariant('addHotel')}
            </Button>
          </div>

          {variants.map((row) => (
            <VariantRowFields
              key={row.key}
              row={row}
              agencyId={agencyId ? Number(agencyId) : undefined}
              destinationCityId={destinationCity?.id}
              onChange={(patch) => updateVariant(row.key, patch)}
              onRemove={() => removeVariant(row.key)}
            />
          ))}
        </div>

        <div>
          <div className="text-sm text-slate-500 mb-1">{t('capacityLabel')}</div>
          <select
            className={selectClass}
            value={capacityStatus}
            onChange={(e) =>
              setCapacityStatus(e.target.value as TourCapacityStatus)
            }
          >
            <option value="available">{tCapacity('available')}</option>
            <option value="filled">{tCapacity('filled')}</option>
            <option value="unknown">{tCapacity('unknown')}</option>
          </select>
        </div>

        {hint && <div className="text-sm text-rose-500">{hint}</div>}

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            {t('cancel')}
          </Button>
          <Button onClick={submit} disabled={createTour.isLoading}>
            {t('submit')}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
