"use client";

import { brand } from "@/config/brand.config";
import { Button } from "@/ui/atoms";
import { Dialog, DialogPanel, Transition, TransitionChild } from "@headlessui/react";
import { IconMenu4, IconX } from "@tabler/icons-react";
import { Link } from "@/i18n/i18n.navigation";
import { useTranslations } from "next-intl";
import React, { Fragment } from "react";
import { SupportModal } from "../support/support.component.modal";
import { MenuItems } from "./dashboard.component.menu-items";
import { NotificationDropdown } from "./dashboard.component.notification-dropdown";



export const Navbar = () => {
    const t = useTranslations('dashboard.shell');

    const [isOpen, setIsOpen] = React.useState(false);

    const [supportModalOpen, setSupportModalOpen] = React.useState(false);

    const openSupportModal = () => {
        setSupportModalOpen(true);
    };

    const closeSupportModal = () => {
        setSupportModalOpen(false);
    };


    return (
        <div className="flex items-center justify-between gap-4">
            <Button aria-label={t('openMenu')} onClick={() => { setIsOpen(true) }} variant="secondary" className="!px-2 lg:hidden">
                <IconMenu4 size={20} />
            </Button>

            <Link href='/' className="flex items-center gap-1.5">
                <img src="/images/logo.svg" alt={t('logoAlt')} className="h-7 lg:h-8" />
                <span className="text-xl font-semibold text-primary">{brand.name}</span>
            </Link>

            <div className="flex items-center gap-3">
                <Button onClick={openSupportModal} variant="white">{t('support')}</Button>
                <NotificationDropdown />
                <SupportModal
                    isOpen={supportModalOpen}
                    onClose={closeSupportModal}
                />
            </div>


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
                        <div className="fixed inset-0 backdrop-blur bg-black/30" />
                    </TransitionChild>

                    <TransitionChild
                        as={Fragment}
                        enter="ease-out duration-300"
                        enterFrom="ltr:-translate-x-full rtl:translate-x-full"
                        enterTo="translate-x-0"
                        leave="ease-in duration-200"
                        leaveFrom="translate-x-0"
                        leaveTo="ltr:-translate-x-full rtl:translate-x-full"
                    >
                        <DialogPanel className="fixed inset-y-0 start-0 w-[80%] max-w-sm bg-white shadow-lift p-6 h-screen flex flex-col">
                            <div className="flex justify-between items-center mb-8">
                                <div className="flex items-center gap-2">
                                    <img src="/images/logo.svg" alt={t('logoAlt')} className="h-5" />
                                    <span className="text-xl font-semibold text-primary">{brand.name}</span>
                                </div>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    className='p-2'
                                    aria-label={t('closeMenu')}
                                    onClick={() => setIsOpen(false)}
                                >
                                    <IconX className="size-4" />
                                </Button>
                            </div>

                            <MenuItems
                                className="flex flex-col space-y-4 grow overflow-hidden lg:overflow-auto"
                                itemClassName="text-slate-600 hover:text-slate-800 text-lg"
                                onClose={() => setIsOpen(false)}
                            />
                        </DialogPanel>
                    </TransitionChild>
                </Dialog>
            </Transition>
        </div>
    )
}
