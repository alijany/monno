'use client';

import { Button, Input } from '@/ui/atoms';
import { Modal } from '@/ui/atoms/ui.modal';
import { IconX } from '@tabler/icons-react';
import { useState } from 'react';
import { useAgencies, useCreateTour } from './tours.api';
import { CreateTourDto, TourCapacityStatus } from './tours.types';

interface CreateTourModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated?: () => void;
}

const selectClass =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-200';

/** Manual tour entry (E1-6 groundwork). Empty fields stay "نامشخص". */
export function CreateTourModal({
  isOpen,
  onClose,
  onCreated,
}: CreateTourModalProps) {
  const { data: agencies } = useAgencies();
  const createTour = useCreateTour();

  const [agencyId, setAgencyId] = useState('');
  const [title, setTitle] = useState('');
  const [destination, setDestination] = useState('');
  const [hotelName, setHotelName] = useState('');
  const [hotelStars, setHotelStars] = useState('');
  const [nights, setNights] = useState('');
  const [departureDate, setDepartureDate] = useState('');
  const [returnDate, setReturnDate] = useState('');
  const [priceAmount, setPriceAmount] = useState('');
  const [capacityStatus, setCapacityStatus] =
    useState<TourCapacityStatus>('available');
  const [hint, setHint] = useState<string | undefined>();

  const submit = async () => {
    if (!agencyId) {
      setHint('انتخاب آژانس الزامی است.');
      return;
    }
    const dto: CreateTourDto = {
      agencyId: Number(agencyId),
      title: title.trim() || undefined,
      destination: destination.trim() || undefined,
      hotelName: hotelName.trim() || undefined,
      hotelStars: hotelStars ? Number(hotelStars) : undefined,
      nights: nights ? Number(nights) : undefined,
      departureDate: departureDate
        ? new Date(departureDate).toISOString()
        : undefined,
      returnDate: returnDate ? new Date(returnDate).toISOString() : undefined,
      priceAmount: priceAmount ? Number(priceAmount) : undefined,
      capacityStatus,
    };
    try {
      await createTour.submit(dto);
      onCreated?.();
      onClose();
    } catch {
      setHint('ثبت تور ناموفق بود؛ دوباره تلاش کنید.');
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
          <div className="font-bold text-lg text-slate-700">ثبت تور جدید</div>
          <Button variant="outline" className="!px-2" onClick={onClose}>
            <IconX className="size-4" />
          </Button>
        </div>

        <div>
          <div className="text-sm text-slate-500 mb-1">آژانس</div>
          <select
            className={selectClass}
            value={agencyId}
            onChange={(e) => setAgencyId(e.target.value)}
          >
            <option value="">انتخاب کنید…</option>
            {agencies?.items?.map((agency) => (
              <option key={agency.id} value={agency.id}>
                {agency.name}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <Input
            label="عنوان تور"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="تور کیش ۳ شب"
          />
          <Input
            label="مقصد"
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
            placeholder="کیش"
          />
          <Input
            label="هتل"
            value={hotelName}
            onChange={(e) => setHotelName(e.target.value)}
          />
          <Input
            label="ستاره هتل"
            type="number"
            value={hotelStars}
            onChange={(e) => setHotelStars(e.target.value)}
            dir="ltr"
          />
          <Input
            label="تعداد شب"
            type="number"
            value={nights}
            onChange={(e) => setNights(e.target.value)}
            dir="ltr"
          />
          <Input
            label="قیمت (تومان)"
            type="number"
            value={priceAmount}
            onChange={(e) => setPriceAmount(e.target.value)}
            dir="ltr"
          />
          <Input
            label="تاریخ رفت"
            type="date"
            value={departureDate}
            onChange={(e) => setDepartureDate(e.target.value)}
            dir="ltr"
          />
          <Input
            label="تاریخ برگشت"
            type="date"
            value={returnDate}
            onChange={(e) => setReturnDate(e.target.value)}
            dir="ltr"
          />
        </div>

        <div>
          <div className="text-sm text-slate-500 mb-1">وضعیت ظرفیت</div>
          <select
            className={selectClass}
            value={capacityStatus}
            onChange={(e) =>
              setCapacityStatus(e.target.value as TourCapacityStatus)
            }
          >
            <option value="available">موجود</option>
            <option value="filled">تکمیل</option>
            <option value="unknown">نامشخص</option>
          </select>
        </div>

        {hint && <div className="text-sm text-rose-500">{hint}</div>}

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            انصراف
          </Button>
          <Button onClick={submit} disabled={createTour.isLoading}>
            ثبت تور
          </Button>
        </div>
      </div>
    </Modal>
  );
}
