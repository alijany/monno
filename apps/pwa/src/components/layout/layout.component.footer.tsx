'use client';

import { brand } from '@/config/brand.config';
import { IconMail } from '@tabler/icons-react';
import Image from 'next/image';
import Link from 'next/link';
import React from 'react';

/**
 * Public footer. Besides navigation it carries the **legal block** — the
 * privacy policy, terms and data-deletion pages are hard Meta App Review
 * prerequisites and a reviewer looks for them here (E7-5).
 */

const siteLinks = [
  { href: '/tours', label: 'تورهای فعال' },
  { href: '/for-agencies', label: 'برای آژانس‌ها' },
  { href: '/#faq', label: 'سوال‌های متداول' },
  { href: '/login', label: 'ورود به پنل' },
];

const legalLinks = [
  { href: '/privacy', label: 'سیاست حریم خصوصی' },
  { href: '/terms', label: 'شرایط استفاده' },
  { href: '/data-deletion', label: 'حذف اطلاعات' },
];

export const Footer: React.FC = () => {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="container mx-auto grid max-w-6xl grid-cols-1 gap-10 px-4 py-12 sm:px-6 md:px-8 lg:grid-cols-4">
        <div className="lg:col-span-2">
          <div className="mb-4 flex items-center gap-2">
            <Image
              src="/images/logo.svg"
              alt={brand.name}
              width={32}
              height={32}
              className="size-8"
            />
            <span className="text-lg font-bold text-slate-800">
              {brand.name}
            </span>
            <span className="text-[11px] text-slate-400">{brand.tagline}</span>
          </div>
          <p className="max-w-md text-[12px] leading-relaxed text-slate-500">
            {brand.description}
          </p>
          <a
            href={`mailto:${brand.contact.email}`}
            className="mt-4 inline-flex items-center gap-2 text-[12px] text-slate-600 transition hover:text-primary"
          >
            <IconMail size={16} className="text-primary" />
            <span dir="ltr">{brand.contact.email}</span>
          </a>
        </div>

        <nav aria-label="نقشه سایت">
          <h4 className="mb-4 text-[12px] font-semibold text-slate-700">
            نقشه سایت
          </h4>
          <ul className="space-y-2.5 text-[12px]">
            {siteLinks.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="text-slate-500 transition hover:text-slate-800"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label="قوانین و حریم خصوصی">
          <h4 className="mb-4 text-[12px] font-semibold text-slate-700">
            قوانین
          </h4>
          <ul className="space-y-2.5 text-[12px]">
            {legalLinks.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="text-slate-500 transition hover:text-slate-800"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>

      <div className="border-t border-slate-100 px-4 py-6 text-center text-[11px] text-slate-400">
        {brand.copyright}
      </div>
    </footer>
  );
};
