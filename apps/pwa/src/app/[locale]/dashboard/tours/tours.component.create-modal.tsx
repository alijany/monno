'use client';

import { CitySelect } from '@/components/locations/locations.component.city-select';
import { LocationCity } from '@/libs/locations/locations.types';
import { Button, Input } from '@/ui/atoms';
import { Modal } from '@/ui/atoms/ui.modal';
import { IconPlus, IconTrash, IconX } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useAgencies, useCreateTour } from './tours.api';
import {
  CreateTourDto,
  CreateTourVariantDto,
  TourCapacityStatus,
} from './tours.types';

interface VariantDraft extends CreateTourVariantDto {
  key: number;
}

let variantKeySeq = 0;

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

  const [agencyId, setAgencyId] = useState('');
  const [title, setTitle] = useState('');
  const [destinationCity, setDestinationCity] = useState<LocationCity | null>(
    null,
  );
  const [hotelName, setHotelName] = useState('');
  const [hotelStars, setHotelStars] = useState('');
  const [nights, setNights] = useState('');
  const [departureDate, setDepartureDate] = useState('');
  const [returnDate, setReturnDate] = useState('');
  const [priceAmount, setPriceAmount] = useState('');
  const [capacityStatus, setCapacityStatus] =
    useState<TourCapacityStatus>('available');
  const [variants, setVariants] = useState<VariantDraft[]>([]);
  const [hint, setHint] = useState<string | undefined>();

  const addVariant = () =>
    setVariants((v) => [...v, { key: variantKeySeq++ }]);
  const removeVariant = (key: number) =>
    setVariants((v) => v.filter((row) => row.key !== key));
  const updateVariant = (key: number, patch: Partial<CreateTourVariantDto>) =>
    setVariants((v) =>
      v.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    );

  const submit = async () => {
    if (!agencyId) {
      setHint(t('agencyRequired'));
      return;
    }
    const variantDtos: CreateTourVariantDto[] = variants
      .filter((v) => v.hotelName?.trim())
      .map((row) => ({
        hotelName: row.hotelName?.trim(),
        hotelStars: row.hotelStars ? Number(row.hotelStars) : undefined,
        roomBasis: row.roomBasis?.trim() || undefined,
        priceAmount: row.priceAmount ? Number(row.priceAmount) : undefined,
      }));
    const dto: CreateTourDto = {
      agencyId: Number(agencyId),
      title: title.trim() || undefined,
      // Send the id, plus the display name so the tour still reads correctly
      // wherever the raw text is shown.
      destinationCityId: destinationCity?.id,
      destination: destinationCity
        ? (destinationCity.nameFa ?? destinationCity.nameEn)
        : undefined,
      hotelName: hotelName.trim() || undefined,
      hotelStars: hotelStars ? Number(hotelStars) : undefined,
      nights: nights ? Number(nights) : undefined,
      departureDate: departureDate
        ? new Date(departureDate).toISOString()
        : undefined,
      returnDate: returnDate ? new Date(returnDate).toISOString() : undefined,
      priceAmount: priceAmount ? Number(priceAmount) : undefined,
      capacityStatus,
      variants: variantDtos.length ? variantDtos : undefined,
    };
    try {
      await createTour.submit(dto);
      onCreated?.();
      onClose();
    } catch {
      setHint(t('submitError'));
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
            onChange={(e) => setAgencyId(e.target.value)}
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
          <Input
            label={variants.length ? t('hotelLabelWithVariants') : t('hotelLabel')}
            value={hotelName}
            onChange={(e) => setHotelName(e.target.value)}
            disabled={variants.length > 0}
          />
          <Input
            label={t('hotelStarsLabel')}
            type="number"
            value={hotelStars}
            onChange={(e) => setHotelStars(e.target.value)}
            dir="ltr"
            disabled={variants.length > 0}
          />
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
            <div
              key={row.key}
              className="grid grid-cols-1 lg:grid-cols-[2fr_1fr_1fr_1fr_auto] gap-2 items-end"
            >
              <Input
                label={tVariant('hotelName')}
                value={row.hotelName ?? ''}
                onChange={(e) =>
                  updateVariant(row.key, { hotelName: e.target.value })
                }
              />
              <Input
                label={tVariant('stars')}
                type="number"
                dir="ltr"
                value={row.hotelStars ?? ''}
                onChange={(e) =>
                  updateVariant(row.key, {
                    hotelStars: e.target.value ? Number(e.target.value) : undefined,
                  })
                }
              />
              <Input
                label={tVariant('roomType')}
                value={row.roomBasis ?? ''}
                onChange={(e) =>
                  updateVariant(row.key, { roomBasis: e.target.value })
                }
                placeholder={tVariant('roomTypePlaceholder')}
              />
              <Input
                label={tVariant('price')}
                type="number"
                dir="ltr"
                value={row.priceAmount ?? ''}
                onChange={(e) =>
                  updateVariant(row.key, {
                    priceAmount: e.target.value ? Number(e.target.value) : undefined,
                  })
                }
              />
              <Button
                variant="ghost"
                size="sm"
                className="text-rose-500 hover:text-rose-600"
                onClick={() => removeVariant(row.key)}
              >
                <IconTrash className="size-4" />
              </Button>
            </div>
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
