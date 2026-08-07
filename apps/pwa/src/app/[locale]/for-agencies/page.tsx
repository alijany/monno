import { RootLayout } from '@/components/layout/layout.component.root';
import { FaqSection } from '@/components/marketing/marketing.component.faq';
import { AgencyFeatureKey, brand } from '@/config/brand.config';
import { Button } from '@/ui/atoms';
import {
  IconAlertTriangle,
  IconArrowLeft,
  IconBrandInstagram,
  IconCalendarTime,
  IconCheck,
  IconMessageChatbot,
  IconShieldCheck,
  IconSparkles,
} from '@tabler/icons-react';
import type { Metadata } from 'next';
import Link from 'next/link';

/**
 * The agency landing (B2B) — its own page since 2026-08-04.
 *
 * Split from `/` on the founder's call: the traveler page sells a listing, this
 * one sells a service, and a single page doing both weakened each. A server
 * component so it can carry its own metadata (the FAQ is the only interactive
 * part and is a client component).
 */

const { hero, problem, features, safety, steps, cta, faq, meta } =
  brand.agencyLanding;

export const metadata: Metadata = {
  title: meta.title,
  description: meta.description,
};

const featureIcons: Record<AgencyFeatureKey, React.ReactNode> = {
  planner: <IconCalendarTime className="size-6" stroke={1.6} />,
  agent: <IconMessageChatbot className="size-6" stroke={1.6} />,
  listing: <IconSparkles className="size-6" stroke={1.6} />,
};

export default function ForAgenciesPage() {
  return (
    <RootLayout navbarTransparent>
      <Hero />
      <Problem />
      <Features />
      <HowItWorks />
      <Safety />
      <FaqSection heading={faq.heading} subheading={faq.subheading} items={faq.items} />
      <FinalCta />
    </RootLayout>
  );
}

/** Dark hero — visually signals "different surface" from the traveler page. */
function Hero() {
  return (
    <section className="relative overflow-hidden bg-slate-950 pb-16 pt-20 sm:pb-24 sm:pt-28">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_80%_-10%,rgba(56,189,248,0.22),transparent_55%),radial-gradient(circle_at_5%_90%,rgba(244,63,94,0.16),transparent_50%)]"
      />
      <div className="container relative mx-auto max-w-4xl px-4 text-center sm:px-6 md:px-8">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11px] text-white/70 backdrop-blur">
          <IconBrandInstagram size={14} />
          {hero.eyebrow}
        </span>

        <h1 className="mt-6 text-2xl font-black leading-snug text-white sm:text-5xl">
          {hero.heading}
        </h1>

        <p className="mx-auto mt-5 max-w-2xl text-[13px] leading-relaxed text-white/70 sm:text-base">
          {hero.body}
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <a href={`mailto:${brand.contact.email}`}>
            <Button
              size="lg"
              variant="white"
              className="rounded-2xl bg-white text-slate-950 hover:bg-slate-100"
            >
              {hero.cta1}
            </Button>
          </a>
          <Link href="/login">
            <Button
              size="lg"
              variant="ghost"
              /* `ghost` carries bg-white/20, which reads as a grey slab on dark. */
              className="rounded-2xl border border-white/25 bg-transparent text-white/85 hover:bg-white/10 hover:text-white"
            >
              {hero.cta2}
            </Button>
          </Link>
        </div>

        <ul className="mt-8 flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
          {hero.badges.map((badge) => (
            <li
              key={badge}
              className="flex items-center gap-1.5 text-[11.5px] text-white/60"
            >
              <IconCheck size={14} className="text-emerald-400" />
              {badge}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** Opens on the pain, not the features — it's the reason the product exists. */
function Problem() {
  return (
    <section className="bg-white py-14 sm:py-20">
      <div className="container mx-auto max-w-6xl px-4 sm:px-6 md:px-8">
        <div className="max-w-2xl">
          <h2 className="text-xl font-black text-slate-900 sm:text-3xl">
            {problem.heading}
          </h2>
          <p className="mt-3 text-[13px] leading-relaxed text-slate-500 sm:text-[15px]">
            {problem.body}
          </p>
        </div>

        <div className="mt-8 grid gap-5 md:grid-cols-3">
          {problem.points.map((point) => (
            <div
              key={point.title}
              className="rounded-3xl border border-slate-200/70 bg-slate-50/60 p-6"
            >
              <span className="inline-flex size-10 items-center justify-center rounded-2xl bg-rose-50 text-rose-500">
                <IconAlertTriangle className="size-5" stroke={1.6} />
              </span>
              <h3 className="mt-4 text-[14px] font-bold text-slate-900">
                {point.title}
              </h3>
              <p className="mt-2 text-[12px] leading-relaxed text-slate-500">
                {point.desc}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Features() {
  return (
    <section className="bg-slate-50 py-14 sm:py-20">
      <div className="container mx-auto max-w-6xl px-4 sm:px-6 md:px-8">
        <h2 className="max-w-2xl text-xl font-black text-slate-900 sm:text-3xl">
          سه کاری که برایتان انجام می‌دهیم
        </h2>

        <div className="mt-8 grid gap-5 lg:grid-cols-3">
          {features.map((feature) => (
            <div
              key={feature.title}
              className="flex flex-col rounded-3xl border border-slate-200/70 bg-white p-6 shadow-[0_18px_45px_-35px_rgba(15,23,42,0.5)]"
            >
              <span className="inline-flex size-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                {featureIcons[feature.icon]}
              </span>
              <h3 className="mt-4 text-[15px] font-bold text-slate-900">
                {feature.title}
              </h3>
              <p className="mt-2 text-[12px] leading-relaxed text-slate-500">
                {feature.desc}
              </p>
              <ul className="mt-4 space-y-2 border-t border-slate-100 pt-4">
                {feature.points.map((point) => (
                  <li
                    key={point}
                    className="flex items-start gap-2 text-[11.5px] text-slate-600"
                  >
                    <IconCheck
                      size={14}
                      className="mt-0.5 shrink-0 text-emerald-500"
                    />
                    {point}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function HowItWorks() {
  return (
    <section className="bg-white py-14 sm:py-20">
      <div className="container mx-auto max-w-5xl px-4 sm:px-6 md:px-8">
        <h2 className="text-xl font-black text-slate-900 sm:text-3xl">
          چطور شروع می‌شود
        </h2>

        <ol className="mt-8 grid gap-6 md:grid-cols-3">
          {steps.map((step) => (
            <li key={step.step} className="flex gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-indigo-500 text-[13px] font-bold text-white">
                {step.step}
              </span>
              <div>
                <h3 className="text-[14px] font-bold text-slate-900">
                  {step.title}
                </h3>
                <p className="mt-1 text-[12px] leading-relaxed text-slate-500">
                  {step.desc}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/** Account safety is the first objection an agency raises — it gets its own band. */
function Safety() {
  return (
    <section className="relative overflow-hidden bg-slate-950 py-14 sm:py-20">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_15%_0%,rgba(16,185,129,0.16),transparent_55%)]"
      />
      <div className="container relative mx-auto max-w-5xl px-4 sm:px-6 md:px-8">
        <div className="grid gap-8 lg:grid-cols-2">
          <div>
            <h2 className="flex items-start gap-2.5 text-xl font-black text-white sm:text-3xl">
              <IconShieldCheck
                className="mt-1 size-7 shrink-0 text-emerald-400"
                stroke={1.6}
              />
              {safety.heading}
            </h2>
            <p className="mt-4 text-[13px] leading-relaxed text-white/65">
              {safety.body}
            </p>
          </div>

          <ul className="space-y-3 rounded-3xl border border-white/10 bg-white/[0.05] p-6 backdrop-blur-xl">
            {safety.points.map((point) => (
              <li
                key={point}
                className="flex items-start gap-2.5 text-[12.5px] text-white/80"
              >
                <IconCheck
                  size={15}
                  className="mt-0.5 shrink-0 text-emerald-400"
                />
                {point}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

function FinalCta() {
  return (
    <section className="bg-slate-50 py-14 sm:py-20">
      <div className="container mx-auto max-w-4xl px-4 text-center sm:px-6 md:px-8">
        <h2 className="text-xl font-black text-slate-900 sm:text-3xl">
          {cta.heading}
        </h2>
        <p className="mx-auto mt-3 max-w-xl text-[13px] leading-relaxed text-slate-500">
          {cta.body}
        </p>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <a href={`mailto:${brand.contact.email}`}>
            <Button
              size="lg"
              variant="primary"
              className="rounded-2xl text-white shadow-lg shadow-primary/25"
            >
              {cta.cta1}
            </Button>
          </a>
          <Link
            href="/login"
            className="group inline-flex items-center gap-1.5 text-[12px] font-semibold text-slate-600 transition hover:text-primary"
          >
            {cta.cta2}
            <IconArrowLeft
              size={15}
              className="transition-transform group-hover:-translate-x-0.5"
            />
          </Link>
        </div>

        <p className="mt-5 text-[11px] text-slate-400">{cta.footnote}</p>
      </div>
    </section>
  );
}
