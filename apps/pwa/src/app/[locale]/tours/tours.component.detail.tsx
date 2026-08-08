'use client';

import {
  capacityLabels,
  capacityShortLabels,
  capacityTones,
  formatAmount,
  formatCurrency,
  formatNights,
  formatPriceBasis,
  formatRelativeTime,
  formatStars,
  formatTourDate,
  formatTourPrice,
} from '@/libs/format/format.tour';
import { cn } from '@/libs/style/style.util.helpers';
import {
  IconAlertCircle,
  IconBrandInstagram,
  IconBuildingSkyscraper,
  IconCalendarEvent,
  IconCheck,
  IconChevronLeft,
  IconMapPin,
  IconMoon,
  IconPhone,
  IconPlaneTilt,
} from '@tabler/icons-react';
import { useLocale } from 'next-intl';
import Link from 'next/link';
import { useState } from 'react';
import { TourImage } from './tours.component.image';
import {
  PublicTour,
  PublicTourVariant,
  tourDestinationLabel,
  tourDestinationToneKey,
} from './tours.types';

/**
 * Tour detail — the decision page.
 *
 * Three jobs, in order: show every fact the agency actually stated (and mark
 * the ones it didn't), make the hotel options comparable, and get the traveler
 * to the agency. The contact panel is sticky on desktop and pinned to the
 * bottom on mobile, because reaching the agency is the page's only conversion.
 */
export function TourDetail({ tour }: { tour: PublicTour }) {
  const locale = useLocale();
  const destination = tourDestinationLabel(tour, locale);
  const price = formatTourPrice(tour);
  const isFilled = tour.capacityStatus === 'filled';
  // Detail view carries the year — a traveler comparing departures needs it.
  const departure = formatTourDate(tour.departureDate, tour.departureDateRaw, {
    withYear: true,
  });
  const returning = formatTourDate(tour.returnDate, tour.returnDateRaw, {
    withYear: true,
  });
  const confirmedAt = formatRelativeTime(tour.capacityConfirmedAt);
  const basis = formatPriceBasis(tour.priceBasis);

  return (
    <div className="container mx-auto max-w-6xl px-4 pb-32 pt-4 sm:px-6 md:px-8 lg:pb-16">
      <Breadcrumb destination={destination} />

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <main className="min-w-0 space-y-6">
          <Gallery tour={tour} />

          <section>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={cn(
                  'rounded-full px-3 py-1 text-[11px] font-medium ring-1',
                  capacityTones[tour.capacityStatus],
                )}
              >
                {capacityLabels[tour.capacityStatus]}
              </span>
              {confirmedAt && (
                <span className="flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-[11px] text-emerald-700 ring-1 ring-emerald-600/15">
                  <span className="size-1.5 rounded-full bg-emerald-500" />
                  تایید شده‌ی {confirmedAt}
                </span>
              )}
            </div>

            <h1 className="mt-3 text-xl font-black leading-snug text-slate-900 sm:text-3xl">
              {destination ? `تور ${destination}` : (tour.title ?? 'تور')}
            </h1>
            {tour.title && destination && (
              <p className="mt-2 text-[13px] leading-relaxed text-slate-600 sm:text-[15px]">
                {tour.title}
              </p>
            )}
          </section>

          <QuickFacts tour={tour} departure={departure} returning={returning} />

          {tour.variants.length > 0 && <HotelOptions tour={tour} />}

          {tour.services && tour.services.length > 0 && (
            <Section title="خدمات تور">
              <ul className="flex flex-wrap gap-2">
                {tour.services.map((service) => (
                  <li
                    key={service}
                    className="flex items-center gap-1.5 rounded-xl bg-slate-50 px-3 py-1.5 text-[12px] text-slate-700 ring-1 ring-slate-200/70"
                  >
                    <IconCheck size={14} className="text-emerald-500" />
                    {service}
                  </li>
                ))}
              </ul>
            </Section>
          )}

          <p className="flex items-start gap-2 rounded-2xl bg-amber-50/70 p-4 text-[11px] leading-relaxed text-amber-800 ring-1 ring-amber-200/60">
            <IconAlertCircle size={16} className="mt-0.5 shrink-0" />
            <span>
              قیمت و ظرفیت را آژانس برگزارکننده اعلام کرده و ممکن است تغییر کند.
              پیش از پرداخت، جزئیات را مستقیماً با آژانس تایید کنید. ما واسطه‌ی
              فروش نیستیم و هزینه‌ای از شما دریافت نمی‌کنیم.
            </span>
          </p>
        </main>

        <aside className="lg:sticky lg:top-28 lg:h-fit">
          <ContactPanel
            tour={tour}
            price={price}
            basis={basis}
            isFilled={isFilled}
          />
        </aside>
      </div>

      <MobileActionBar tour={tour} price={price} isFilled={isFilled} />
    </div>
  );
}

function Breadcrumb({ destination }: { destination?: string }) {
  return (
    <nav
      aria-label="مسیر صفحه"
      className="mb-4 flex items-center gap-1 text-[11px] text-slate-400"
    >
      <Link href="/" className="transition hover:text-slate-600">
        خانه
      </Link>
      <IconChevronLeft size={13} />
      <Link href="/tours" className="transition hover:text-slate-600">
        تورها
      </Link>
      {destination && (
        <>
          <IconChevronLeft size={13} />
          <span className="text-slate-600">{destination}</span>
        </>
      )}
    </nav>
  );
}

/** Main image plus thumbnails; falls back to the designed placeholder. */
function Gallery({ tour }: { tour: PublicTour }) {
  const locale = useLocale();
  const destination = tourDestinationLabel(tour, locale);
  const images = tour.images ?? [];
  const [active, setActive] = useState(0);
  const isFilled = tour.capacityStatus === 'filled';

  return (
    <div className="space-y-2">
      <div className="relative aspect-[16/10] overflow-hidden rounded-3xl bg-slate-100 sm:aspect-[16/9]">
        <TourImage
          src={images[active]}
          destination={destination}
          toneKey={tourDestinationToneKey(tour)}
          className={cn(isFilled && 'opacity-70 grayscale')}
          iconClassName="size-16"
        />
        {tour.origin && (
          <span className="absolute bottom-3 start-3 flex items-center gap-1.5 rounded-full bg-slate-950/50 px-3 py-1.5 text-[11px] text-white backdrop-blur">
            <IconPlaneTilt size={14} />
            پرواز از {tour.origin}
          </span>
        )}
      </div>

      {images.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {images.map((image, index) => (
            <button
              key={image}
              type="button"
              onClick={() => setActive(index)}
              aria-label={`تصویر ${index + 1}`}
              className={cn(
                'size-16 shrink-0 overflow-hidden rounded-xl ring-2 transition',
                active === index
                  ? 'ring-primary'
                  : 'ring-transparent hover:ring-slate-300',
              )}
            >
              <TourImage
                src={image}
                destination={destination}
                toneKey={tourDestinationToneKey(tour)}
                iconClassName="size-5"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function QuickFacts({
  tour,
  departure,
  returning,
}: {
  tour: PublicTour;
  departure?: string;
  returning?: string;
}) {
  const locale = useLocale();
  const facts = [
    {
      icon: <IconMapPin size={17} stroke={1.6} />,
      label: 'مقصد',
      value: tourDestinationLabel(tour, locale),
    },
    {
      icon: <IconCalendarEvent size={17} stroke={1.6} />,
      label: 'تاریخ رفت',
      value: departure,
    },
    {
      icon: <IconCalendarEvent size={17} stroke={1.6} />,
      label: 'تاریخ برگشت',
      value: returning,
    },
    {
      icon: <IconMoon size={17} stroke={1.6} />,
      label: 'مدت اقامت',
      value: formatNights(tour.nights),
    },
    {
      icon: <IconPlaneTilt size={17} stroke={1.6} />,
      label: 'نوع پرواز',
      value: tour.flightType,
    },
    {
      icon: <IconBuildingSkyscraper size={17} stroke={1.6} />,
      label: 'هتل',
      // `hotelName` is denormalized only for single-option tours, so on a
      // multi-option tour it is null *by design* — calling that "نامشخص" would
      // contradict the hotel list sitting right below.
      value:
        tour.hotelName ??
        (tour.variants.length > 1
          ? `${formatAmount(tour.variants.length)} گزینه`
          : tour.variants[0]?.hotelName),
    },
  ];

  return (
    <Section title="مشخصات تور">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {facts.map((fact) => (
          <div
            key={fact.label}
            className="rounded-2xl border border-slate-200/70 bg-white p-3"
          >
            <dt className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <span className="text-slate-400">{fact.icon}</span>
              {fact.label}
            </dt>
            {/* An absent fact is labelled, not hidden and not invented. */}
            <dd
              className={cn(
                'mt-1 text-[13px] font-medium',
                fact.value ? 'text-slate-800' : 'text-slate-400',
              )}
            >
              {fact.value ?? 'نامشخص'}
            </dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}

/**
 * The hotel options behind the price range — the thing a traveler actually
 * compares, and the reason the tour shows "از X تا Y" rather than one number.
 */
function HotelOptions({ tour }: { tour: PublicTour }) {
  return (
    <Section
      title="گزینه‌های هتل"
      hint={`${formatAmount(tour.variants.length)} گزینه`}
    >
      <ul className="space-y-2">
        {tour.variants.map((variant) => (
          <VariantRow key={variant.id} variant={variant} />
        ))}
      </ul>
    </Section>
  );
}

function VariantRow({ variant }: { variant: PublicTourVariant }) {
  const stars = formatStars(variant.hotelStars);
  const isFilled = variant.capacityStatus === 'filled';

  return (
    <li
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5 transition',
        isFilled
          ? 'border-slate-200/60 bg-slate-50/60'
          : 'border-slate-200/70 bg-white hover:border-slate-300',
      )}
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span
            className={cn(
              'truncate text-[13px] font-semibold',
              isFilled ? 'text-slate-400' : 'text-slate-800',
            )}
          >
            {variant.hotelName ?? 'هتل نامشخص'}
          </span>
          {stars && <span className="text-[12px] text-amber-500">{stars}</span>}
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-slate-400">
          {variant.roomBasis && <span>{variant.roomBasis}</span>}
          {variant.flightType && <span>· {variant.flightType}</span>}
        </div>
      </div>

      <div className="flex items-center gap-3">
        <span
          className={cn(
            'rounded-full px-2 py-0.5 text-[10px] ring-1',
            capacityTones[variant.capacityStatus],
          )}
        >
          {capacityShortLabels[variant.capacityStatus]}
        </span>
        <div className="text-end">
          {variant.priceAmount != null ? (
            <>
              <span
                className={cn(
                  'text-[15px] font-bold',
                  isFilled ? 'text-slate-400' : 'text-slate-900',
                )}
              >
                {formatAmount(variant.priceAmount)}
              </span>
              <span className="ms-1 text-[10px] text-slate-400">
                {formatCurrency(variant.priceCurrency)}
              </span>
            </>
          ) : (
            <span className="text-[12px] text-slate-400">قیمت نامشخص</span>
          )}
        </div>
      </div>
    </li>
  );
}

/** Price, availability, and the way to reach the agency. */
function ContactPanel({
  tour,
  price,
  basis,
  isFilled,
}: {
  tour: PublicTour;
  price: ReturnType<typeof formatTourPrice>;
  basis?: string;
  isFilled: boolean;
}) {
  const { phone, instagram, name } = tour.agency;

  return (
    <div className="space-y-3 rounded-3xl border border-slate-200/70 bg-white p-5 shadow-[0_20px_50px_-35px_rgba(15,23,42,0.5)]">
      <div>
        {price.known ? (
          <>
            <span className="text-[11px] text-slate-400">
              {price.upperAmount ? 'قیمت از' : 'قیمت'}
            </span>
            <div className="mt-0.5 flex items-baseline gap-1.5">
              <span
                className={cn(
                  'text-2xl font-black tracking-tight',
                  isFilled ? 'text-slate-400' : 'text-slate-900',
                )}
              >
                {price.amount}
              </span>
              <span className="text-[12px] text-slate-500">
                {price.currency}
              </span>
            </div>
            {price.upperAmount && (
              <span className="mt-0.5 block text-[11px] text-slate-400">
                تا {price.upperAmount} {price.currency} بسته به هتل
              </span>
            )}
            {basis && (
              <span className="mt-0.5 block text-[11px] text-slate-400">
                {basis}
              </span>
            )}
          </>
        ) : (
          <>
            <span className="text-[15px] font-bold text-slate-700">
              قیمت اعلام نشده
            </span>
            <span className="mt-1 block text-[11px] leading-relaxed text-slate-400">
              آژانس قیمتی برای این تور ثبت نکرده است. برای قیمت دقیق تماس
              بگیرید.
            </span>
          </>
        )}
      </div>

      {isFilled && (
        <p className="rounded-xl bg-rose-50 px-3 py-2 text-[11px] leading-relaxed text-rose-700 ring-1 ring-rose-200/60">
          ظرفیت این تور تکمیل شده است. برای تاریخ‌های مشابه با آژانس تماس
          بگیرید.
        </p>
      )}

      <div className="border-t border-dashed border-slate-200 pt-3">
        <span className="text-[11px] text-slate-400">برگزارکننده</span>
        <p className="mt-0.5 text-[13px] font-semibold text-slate-800">{name}</p>
      </div>

      <div className="space-y-2">
        {phone ? (
          <a
            href={`tel:${phone}`}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-[13px] font-semibold text-white shadow-lg shadow-primary/25 transition hover:brightness-110"
          >
            <IconPhone size={17} />
            <span dir="ltr">{phone}</span>
          </a>
        ) : (
          <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-center text-[11px] text-slate-400">
            شماره تماسی ثبت نشده است
          </p>
        )}

        {instagram && (
          <a
            href={`https://instagram.com/${instagram.replace(/^@/, '')}`}
            target="_blank"
            rel="noreferrer noopener"
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-[12px] font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
          >
            <IconBrandInstagram size={17} className="text-rose-500" />
            پیام در اینستاگرام
          </a>
        )}
      </div>
    </div>
  );
}

/** Mobile conversion path: price and the call button always within thumb reach. */
function MobileActionBar({
  tour,
  price,
  isFilled,
}: {
  tour: PublicTour;
  price: ReturnType<typeof formatTourPrice>;
  isFilled: boolean;
}) {
  const { phone } = tour.agency;

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-xl lg:hidden">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          {price.known ? (
            <>
              {price.upperAmount && (
                <span className="block text-[10px] text-slate-400">
                  شروع از
                </span>
              )}
              <span
                className={cn(
                  'flex items-baseline gap-1',
                  isFilled ? 'text-slate-400' : 'text-slate-900',
                )}
              >
                <span className="text-[17px] font-black">{price.amount}</span>
                <span className="text-[10px] text-slate-500">
                  {price.currency}
                </span>
              </span>
            </>
          ) : (
            <span className="text-[12px] font-semibold text-slate-500">
              قیمت نامشخص
            </span>
          )}
        </div>

        {phone ? (
          <a
            href={`tel:${phone}`}
            className="flex shrink-0 items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-[13px] font-semibold text-white shadow-lg shadow-primary/25"
          >
            <IconPhone size={16} />
            تماس با آژانس
          </a>
        ) : (
          <span className="text-[11px] text-slate-400">
            شماره تماس ثبت نشده
          </span>
        )}
      </div>
    </div>
  );
}

function Section({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <div className="mb-3 flex items-baseline justify-between">
        <h2 className="text-[15px] font-bold text-slate-900">{title}</h2>
        {hint && <span className="text-[11px] text-slate-400">{hint}</span>}
      </div>
      {children}
    </section>
  );
}
