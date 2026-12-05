'use client';

import { brand } from '@/config/brand.config';
import { Link } from '@/i18n/i18n.navigation';
import { IconMail, IconMapPin, IconPhone } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import Image from 'next/image';
import React from 'react';

const enamadCode = '7h8XiT8Q3xqawQKvHVNwVM4LH1iDrCqG';
const enamadQuery = `id=676364&Code=${enamadCode}`;

const contactPhones = [
  { number: brand.contact.supportPhone, display: brand.contact.supportPhoneDisplay },
  { number: brand.contact.landlinePhone, display: brand.contact.landlinePhoneDisplay },
];

const siteLinks = [
  { href: '/', label: 'searchTours' },
  { href: '/about', label: 'about' },
  { href: '/for-agencies', label: 'forAgencies' },
  { href: '/for-partners', label: 'forPartners' },
  { href: '/about#faq', label: 'faq' },
  { href: '/login', label: 'login' },
] as const;

const legalLinks = [
  { href: '/privacy', label: 'privacy' },
  { href: '/terms', label: 'terms' },
  { href: '/data-deletion', label: 'dataDeletion' },
] as const;

export const Footer: React.FC = () => {
  const t = useTranslations('footer');

  return (
    <footer className="border-t border-line bg-white">
      <div className="container mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 py-10 sm:px-6 md:px-8 lg:grid-cols-4">
        <div className="lg:col-span-2">
          <div className="mb-3 flex items-center gap-2.5">
            <Image
              src="/images/monno-wordmark.svg"
              alt={brand.name}
              width={71}
              height={25}
              className="h-6 w-auto"
            />
            <span className="border-s border-line ps-2.5 text-[11px] text-slate-400">
              {t('tagline')}
            </span>
          </div>
          <p className="max-w-md text-[12px] leading-6 text-slate-500">
            {t('brandDescription')}
          </p>
          <address className="mt-4 flex flex-col items-start text-xs leading-6 text-slate-600 not-italic">
            {contactPhones.map(({ number, display }) => (
              <a
                key={number}
                href={`tel:${number}`}
                className="inline-flex min-h-11 items-center gap-2 rounded font-medium transition-colors hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <IconPhone size={16} className="shrink-0 text-primary-700" aria-hidden />
                <span dir="ltr">{display}</span>
              </a>
            ))}
            <div className="flex items-start gap-2">
              <IconMapPin size={16} className="mt-1 shrink-0 text-primary-700" aria-hidden />
              <span>{t('address')}</span>
            </div>
            <a
              href={`mailto:${brand.contact.email}`}
              className="inline-flex min-h-11 items-center gap-2 rounded font-medium transition-colors hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <IconMail size={16} className="shrink-0 text-primary-700" aria-hidden />
              <span dir="ltr">{brand.contact.email}</span>
            </a>
          </address>
          <a
            href={`https://trustseal.enamad.ir/?${enamadQuery}`}
            target="_blank"
            rel="noopener"
            referrerPolicy="origin"
            className="mt-2 inline-flex rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {/* The browser requests the official seal with the site's origin as referrer. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`https://trustseal.enamad.ir/logo.aspx?${enamadQuery}`}
              referrerPolicy="origin"
              alt={t('enamad')}
              width={125}
              height={136}
              loading="lazy"
              className="h-auto w-24 cursor-pointer"
              {...{ code: enamadCode }}
            />
          </a>
        </div>

        <nav aria-label={t('sitemapAria')}>
          <h4 className="mb-3 text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500">
            {t('sitemapHeading')}
          </h4>
          <ul className="space-y-2 text-[12px]">
            {siteLinks.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="text-slate-500 transition-colors hover:text-brand-ink"
                >
                  {t(link.label)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label={t('legalAria')}>
          <h4 className="mb-3 text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500">
            {t('legalHeading')}
          </h4>
          <ul className="space-y-2 text-[12px]">
            {legalLinks.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="text-slate-500 transition-colors hover:text-brand-ink"
                >
                  {t(link.label)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>

      <div className="border-t border-line px-4 py-5 text-center text-[11px] text-slate-400">
        {t('copyright')}
      </div>
    </footer>
  );
};
