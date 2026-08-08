'use client';

import { RootLayout } from '@/components/layout/layout.component.root';
import { findCityByName } from '@/libs/locations/locations.api';
import { FaqSection } from '@/components/marketing/marketing.component.faq';
import { TravelerPillarKey, brand } from '@/config/brand.config';
import { Button } from '@/ui/atoms';
import {
  IconArrowLeft,
  IconBrandInstagram,
  IconChevronLeft,
  IconClockCheck,
  IconPhoneCall,
  IconSearch,
  IconShieldCheck,
} from '@tabler/icons-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { usePublicTours } from './tours/tours.api';
import { TourCard, TourCardSkeleton } from './tours/tours.component.card';

const { hero, tours, traveler, faq } = brand.landing;

const pillarIcons: Record<TravelerPillarKey, React.ReactNode> = {
  fresh: <IconClockCheck className="size-6" stroke={1.6} />,
  honest: <IconShieldCheck className="size-6" stroke={1.6} />,
  direct: <IconPhoneCall className="size-6" stroke={1.6} />,
};

/**
 * The traveler landing (B2C).
 *
 * The two audiences have separate pages (founder, 2026-08-04): everything that
 * sells to agencies lives at `/for-agencies`, and this page keeps only a single
 * link across for the agency who lands here by mistake. Mixing the two pitches
 * made both weaker — a traveler doesn't care about post scheduling, and an
 * agency evaluating the suite shouldn't have to scroll past tour cards.
 */
export default function Landing() {
  return (
    <RootLayout navbarTransparent>
      <Hero />
      <LatestTours />
      <TravelerPillars />
      <Faq />
      <AgencyCrossLink />
    </RootLayout>
  );
}

function Hero() {
  const router = useRouter();
  const [query, setQuery] = useState('');

  /**
   * Prefer the structured filter when the text names a city we know: that
   * matches on the *resolved place*, so it also finds tours an agency wrote
   * differently ("Kish", "جزیره کیش"). Anything we can't resolve still goes
   * through as free text, which is what keeps unresolved tours findable.
   */
  const search = async (destination: string) => {
    const trimmed = destination.trim();
    if (!trimmed) {
      router.push('/tours');
      return;
    }
    const city = await findCityByName(trimmed);
    const text = `destination=${encodeURIComponent(trimmed)}`;
    // The text rides along even when a city matched, so the listing's search
    // box shows what was searched for instead of appearing empty.
    router.push(
      city
        ? `/tours?destinationCityId=${city.id}&${text}`
        : `/tours?${text}`,
    );
  };

  return (
    <section className="relative overflow-hidden pb-14 pt-16 sm:pt-24">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_78%_-5%,rgba(1,107,255,0.16),transparent_55%),radial-gradient(circle_at_12%_8%,rgba(244,63,94,0.10),transparent_50%)]"
      />
      <div className="container relative mx-auto max-w-5xl px-4 text-center sm:px-6 md:px-8">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/70 px-3 py-1 text-[11px] text-slate-600 backdrop-blur">
          <span className="size-1.5 animate-pulse rounded-full bg-emerald-500" />
          {hero.eyebrow}
        </span>

        <h1 className="mt-5 text-3xl font-black leading-[1.25] text-slate-900 sm:text-5xl">
          {hero.heading1}
          <br />
          <span className="bg-gradient-to-l from-primary via-indigo-500 to-violet-500 bg-clip-text text-transparent">
            {hero.heading2}
          </span>
        </h1>

        <p className="mx-auto mt-4 max-w-2xl text-[13px] leading-relaxed text-slate-600 sm:text-base">
          {hero.body}
        </p>

        {/* Primary traveler action: straight into the listing. */}
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void search(query);
          }}
          className="mx-auto mt-8 flex max-w-xl flex-col gap-2 rounded-2xl border border-slate-200/80 bg-white/90 p-2 shadow-[0_20px_50px_-30px_rgba(15,23,42,0.5)] backdrop-blur-xl sm:flex-row sm:items-center"
        >
          <div className="relative flex-1">
            <IconSearch
              size={18}
              stroke={1.75}
              className="pointer-events-none absolute inset-y-0 start-3 my-auto text-slate-400"
            />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={hero.searchPlaceholder}
              aria-label={hero.searchPlaceholder}
              className="w-full rounded-xl border-0 bg-transparent py-3 ps-10 pe-3 text-[13px] text-slate-800 outline-none placeholder:text-slate-400"
            />
          </div>
          <Button
            type="submit"
            variant="primary"
            size="lg"
            className="shrink-0 text-white shadow-lg shadow-primary/25"
          >
            {hero.searchCta}
          </Button>
        </form>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-[11px]">
          <span className="text-slate-400">{hero.popularLabel}:</span>
          {hero.popular.map((destination) => (
            <button
              key={destination}
              type="button"
              onClick={() => void search(destination)}
              className="rounded-full border border-slate-200 bg-white px-3 py-1 text-slate-600 transition hover:border-primary/40 hover:text-primary"
            >
              {destination}
            </button>
          ))}
        </div>

        {/* The only B2B element on this page — a way across, not a pitch. */}
        <Link
          href="/for-agencies"
          className="mt-8 inline-flex items-center gap-1.5 text-[12px] font-medium text-slate-500 transition hover:text-primary"
        >
          <IconBrandInstagram size={16} />
          {hero.agencyLink}
          <IconChevronLeft size={14} />
        </Link>
      </div>
    </section>
  );
}

/** Live tours from the public API — the page's proof that this is a real product. */
function LatestTours() {
  const { data, isLoading } = usePublicTours({ limit: 3 });

  return (
    <section className="bg-white py-14 sm:py-20">
      <div className="container mx-auto max-w-6xl px-4 sm:px-6 md:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-black text-slate-900 sm:text-3xl">
              {tours.heading}
            </h2>
            <p className="mt-2 max-w-xl text-[13px] leading-relaxed text-slate-500">
              {tours.subheading}
            </p>
          </div>
          <Link
            href="/tours"
            className="group inline-flex items-center gap-1.5 text-[12px] font-semibold text-primary"
          >
            {tours.cta}
            <IconArrowLeft
              size={16}
              className="transition-transform group-hover:-translate-x-0.5"
            />
          </Link>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {isLoading &&
            Array.from({ length: 3 }).map((_, index) => (
              <TourCardSkeleton key={index} />
            ))}
          {!isLoading &&
            data?.items.map((tour) => <TourCard key={tour.id} tour={tour} />)}
        </div>

        {/* An empty catalogue is stated plainly rather than hidden. */}
        {!isLoading && !data?.items.length && (
          <p className="rounded-2xl border border-dashed border-slate-200 py-10 text-center text-[13px] text-slate-400">
            {tours.empty}
          </p>
        )}
      </div>
    </section>
  );
}

function TravelerPillars() {
  return (
    <section className="bg-slate-50 py-14 sm:py-20">
      <div className="container mx-auto max-w-6xl px-4 sm:px-6 md:px-8">
        <div className="max-w-2xl">
          <h2 className="text-xl font-black text-slate-900 sm:text-3xl">
            {traveler.heading}
          </h2>
          <p className="mt-2 text-[13px] leading-relaxed text-slate-500 sm:text-[15px]">
            {traveler.subheading}
          </p>
        </div>

        <div className="mt-8 grid gap-5 md:grid-cols-3">
          {traveler.pillars.map((pillar) => (
            <div
              key={pillar.title}
              className="rounded-3xl border border-slate-200/70 bg-white p-6 shadow-[0_18px_45px_-35px_rgba(15,23,42,0.5)]"
            >
              <span className="inline-flex size-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                {pillarIcons[pillar.icon]}
              </span>
              <h3 className="mt-4 text-[15px] font-bold text-slate-900">
                {pillar.title}
              </h3>
              <p className="mt-2 text-[12px] leading-relaxed text-slate-500">
                {pillar.desc}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/** The B2B face: what an agency buys, and why it's safe for their account. */
/** Traveler questions only — the agency ones live on `/for-agencies`. */
function Faq() {
  return (
    <FaqSection
      heading={faq.heading}
      subheading={faq.subheading}
      items={faq.items}
    />
  );
}

/**
 * A quiet doorway to the B2B page. Not a pitch: enough for an agency owner who
 * arrived here to find the right page, nothing more.
 */
function AgencyCrossLink() {
  return (
    <section className="bg-slate-50 py-10">
      <div className="container mx-auto max-w-6xl px-4 sm:px-6 md:px-8">
        <Link
          href="/for-agencies"
          className="group flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-slate-200 bg-white px-6 py-5 transition hover:border-primary/40"
        >
          <div className="flex items-center gap-3">
            <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <IconBrandInstagram className="size-5" stroke={1.6} />
            </span>
            <div>
              <p className="text-[13px] font-bold text-slate-900">
                {brand.landing.agencyCrossLink.title}
              </p>
              <p className="mt-0.5 text-[12px] text-slate-500">
                {brand.landing.agencyCrossLink.body}
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-primary">
            {brand.landing.agencyCrossLink.cta}
            <IconArrowLeft
              size={15}
              className="transition-transform group-hover:-translate-x-0.5"
            />
          </span>
        </Link>
      </div>
    </section>
  );
}
