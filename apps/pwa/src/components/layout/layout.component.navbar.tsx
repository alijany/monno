"use client";

import { brand } from '@/config/brand.config';
import { Button } from '@/ui/atoms';
import { Dialog, DialogPanel, Transition, TransitionChild } from '@headlessui/react';
import { IconMail, IconMenu2, IconUser, IconX } from '@tabler/icons-react';
import { Link } from '@/i18n/i18n.navigation';
import { useTranslations } from 'next-intl';
import { Fragment, useState } from 'react';
import { useAuth } from '../auth/auth.context.provider';
import { MenuItems } from "./layout.component.menu-items";

export function Navbar({ transparent }: { transparent?: boolean }) {
  const [isOpen, setIsOpen] = useState(false);
  const { isAuthenticated } = useAuth();
  const t = useTranslations('nav');
  const tCommon = useTranslations('common');

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-line/80 bg-white/90 backdrop-blur-xl">
        <nav
          className={`mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 md:px-8 ${
            transparent ? 'bg-transparent' : ''
          }`}
        >
          <div className="flex items-center gap-3">
            <Button
              className="visible size-10 rounded-full p-0 lg:hidden"
              variant="outline"
              size="sm"
              onClick={() => setIsOpen(true)}
              aria-label={tCommon('openMenu')}
            >
              <IconMenu2 className="size-4" stroke={1.8} />
            </Button>
            <Link href='/' className="flex items-center gap-2.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
              <img src="/images/logo.svg" alt="" className="h-7 w-auto" />
              <span className="text-[19px] font-black tracking-[-0.03em] text-primary">{brand.name}</span>
            </Link>
          </div>

          <MenuItems onClose={() => setIsOpen(false)} className="hidden items-center gap-1 lg:flex" />

          <div className='flex gap-2 items-center'>
            {!isAuthenticated && (
              <>
                <Link className="block" href="/login">
                  <Button
                    variant="primary"
                    size="sm"
                    // Dark, not coral: coral is kept for the traveler's search,
                    // and this is a secondary audience's door.
                    className="flex min-h-10 gap-2 rounded-full bg-brand-ink px-4 text-white shadow-sm hover:bg-slate-800 lg:px-5"
                    aria-label={t('agencyLogin')}
                  >
                    {/* Guests here are agencies — travelers never need an account. */}
                    <div className='hidden text-[13px] lg:block'>{t('agencyLogin')}</div>
                    <IconUser size={17} stroke={1.8} aria-hidden />
                  </Button>
                </Link>
              </>
            )}
            {isAuthenticated && (
              <Link className="block" href="/dashboard">
                <Button
                  variant="white"
                  className="flex min-h-10 gap-3 rounded-full shadow-sm"
                  aria-label={t('dashboard')}
                >
                  <div className='text-sm hidden lg:block'>{t('dashboard')}</div>
                  <IconUser size={20} aria-hidden />
                </Button>
              </Link>
            )}
          </div>
        </nav>
      </header>

      <Transition show={isOpen} as={Fragment}>
        <Dialog onClose={() => setIsOpen(false)} className="relative z-50">
          <TransitionChild
            as={Fragment}
            enter="ease-out duration-300"
            enterFrom="opacity-0"
            enterTo="opacity-100"
            leave="ease-in duration-200"
            leaveFrom="opacity-100"
            leaveTo="opacity-0"
          >
            <div className="fixed inset-0 bg-brand-ink/20 backdrop-blur-sm" />
          </TransitionChild>

          <TransitionChild
            as={Fragment}
            enter="ease-out duration-300"
            enterFrom="-translate-x-full rtl:translate-x-full"
            enterTo="translate-x-0 rtl:translate-x-0"
            leave="ease-in duration-200"
            leaveFrom="translate-x-0 rtl:translate-x-0"
            leaveTo="-translate-x-full rtl:translate-x-full"
          >
            {/* Opens from the start edge, the same side as the menu button. */}
            <DialogPanel className="fixed inset-y-0 start-0 w-[82%] max-w-sm rounded-e-3xl border-e border-line bg-white p-5 shadow-lift">
              <div className="mb-8 flex items-center justify-between border-b border-line pb-5">
                <div className="flex items-center gap-2">
                  <img src="/images/logo.svg" alt="" className="h-7 w-auto" />
                  <span className="text-[19px] font-black tracking-[-0.03em] text-primary">{brand.name}</span>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className='size-10 rounded-full p-0'
                  onClick={() => setIsOpen(false)}
                  aria-label={tCommon('close')}
                >
                  <IconX className="size-4" />
                </Button>
              </div>

              <MenuItems
                className="flex flex-col gap-1"
                itemClassName="rounded-lg px-3 py-2.5 text-[15px] font-medium text-slate-600 transition-colors hover:bg-canvas hover:text-brand-ink"
                onClose={() => setIsOpen(false)}
              />

              <div className="absolute bottom-5 start-5 end-5 border-t border-line pt-5">
                <a href={`mailto:${brand.contact.email}`} className="block" rel="noreferrer">
                  <Button variant="outline" size="md" className="flex w-full items-center justify-center gap-2">
                    <IconMail className="size-4 text-primary-700" />
                    <span dir='ltr' className="text-sm text-slate-600">{brand.contact.email}</span>
                  </Button>
                </a>
              </div>
            </DialogPanel>
          </TransitionChild>
        </Dialog>
      </Transition>
    </>
  );
}
