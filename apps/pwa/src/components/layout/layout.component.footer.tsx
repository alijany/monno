'use client';

import { brand } from '@/config/brand.config';
import { Link } from '@/i18n/i18n.navigation';
import { IconMail } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import Image from 'next/image';
import React from 'react';

/**
 * Public footer. Besides navigation it carries the **legal block** — the
 * privacy policy, terms and data-deletion pages are hard Meta App Review
 * prerequisites and a reviewer looks for them here (E7-5).
 */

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
              src="/images/logo.svg"
              alt=""
              width={27}
              height={24}
              className="h-6 w-auto"
            />
            <span className="text-[17px] font-extrabold tracking-[-0.025em] text-brand-ink">
              {brand.name}
            </span>
            <span className="border-s border-line ps-2.5 text-[11px] text-slate-400">
              {t('tagline')}
            </span>
          </div>
          <p className="max-w-md text-[12px] leading-6 text-slate-500">
            {t('brandDescription')}
          </p>
          <a
            href={`mailto:${brand.contact.email}`}
            className="mt-4 inline-flex items-center gap-2 text-[12px] font-medium text-slate-600 transition-colors hover:text-primary-700"
          >
            <IconMail size={16} className="text-primary-700" />
            <span dir="ltr">{brand.contact.email}</span>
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
