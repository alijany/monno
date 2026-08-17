'use client';

import { useState, useRef, useEffect } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { IconBell, IconCircle, IconPinned, IconSpeakerphone } from '@tabler/icons-react';
import { Button } from '@/ui/atoms/ui.button';
import { Card, CardHeader, CardContent } from '@/ui/atoms/ui.card';
// Avatar intentionally not used for now: emojis are rendered directly; remove Avatar if unused in future
import { Spinner } from '@/ui/atoms/ui.atoms.spinner';
import Link from 'next/link';
import { useNotifications, useUnreadCount, markAsRead, getNotificationsCacheKey } from '@/app/[locale]/dashboard/notifications/notifications.api';
import { NotificationResponse, NotificationCategory } from '@/app/[locale]/dashboard/notifications/notifications.types';
import { mutate } from 'swr';

export function NotificationDropdown() {
    const t = useTranslations('dashboard.notifications.dropdown');
    const format = useFormatter();
    const [isOpen, setIsOpen] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);
    const { data: unreadData } = useUnreadCount();
    const notificationFilters = { limit: 5, page: 0, isRead: false };
    const { data: notificationsData, isLoading: isNotificationsLoading } = useNotifications(notificationFilters);

    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        }

        if (isOpen) {
            document.addEventListener('mousedown', handleClickOutside);
        }

        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [isOpen]);

    const handleNotificationClick = async (notificationId: number, isRead: boolean) => {
        if (!isRead) {
            try {
                await markAsRead(notificationId);
                mutate('/notifications/unread-count');
                mutate(getNotificationsCacheKey(notificationFilters));
            } catch (error) {
                console.error('Failed to mark as read:', error);
            }
        }
        setIsOpen(false);
    };

    // Tabler glyphs rather than emoji: emoji render per-platform, carry no
    // stroke or size contract, and are not interface icons.
    const getCategoryIcon = (category: NotificationCategory) => {
        switch (category) {
            case NotificationCategory.SYSTEM:
                return <IconBell className="size-5" />;
            case NotificationCategory.GENERAL:
                return <IconSpeakerphone className="size-5" />;
            default:
                return <IconPinned className="size-5" />;
        }
    };

    const unreadCount = unreadData?.count || 0;

    return (
        <div className="relative" ref={dropdownRef}>
            <Button
                onClick={() => setIsOpen(!isOpen)}
                variant="white"
                className="relative !px-2"
                aria-label={unreadCount > 0 ? t('unread', { count: unreadCount }) : t('open')}
                aria-expanded={isOpen}
            >
                <IconBell size={20} aria-hidden="true" />
                {unreadCount > 0 && (
                    <span className="absolute -top-1 -end-1 bg-red-600 text-white text-[11px] font-medium rounded-full w-5 h-5 flex items-center justify-center">
                        {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                )}
            </Button>

            {isOpen && (
                <div className="absolute end-0 mt-2 w-80 sm:w-96 z-50">
                    <Card className="bg-white rounded-2xl border border-line shadow-lift max-h-[500px] overflow-hidden flex flex-col">
                        <CardHeader className="p-4 border-b border-line flex flex-row items-center justify-between">
                            <h3 className="font-semibold text-slate-900">{t('title')}</h3>
                            <Link
                                href="/dashboard/notifications"
                                className="text-sm text-primary-700 hover:text-primary-800"
                                onClick={() => setIsOpen(false)}
                            >
                                {t('viewAll')}
                            </Link>
                        </CardHeader>

                        <CardContent className="overflow-y-auto flex-1 p-0">
                            {notificationsData?.items && notificationsData.items.length > 0 ? (
                                <div className="divide-y divide-line">
                                    {notificationsData.items.map((notification: NotificationResponse) => (
                                        <Link
                                            key={notification.id}
                                            href={notification.link || '/dashboard/notifications'}
                                            onClick={() => handleNotificationClick(notification.id, notification.isRead)}
                                            className="block p-4 hover:bg-canvas transition-colors duration-200 ease-out"
                                        >
                                            <div className="flex gap-3">
                                                <div className="flex-shrink-0">
                                                    <div className="rounded-full w-10 h-10 bg-slate-100 text-slate-500 flex items-center justify-center" aria-hidden="true">{getCategoryIcon(notification.category)}</div>
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <div className="flex items-start justify-between gap-2">
                                                        <p className="text-sm font-medium text-slate-800 line-clamp-2">
                                                            {notification.message}
                                                        </p>
                                                        {!notification.isRead && (
                                                            <IconCircle size={12} fill="currentColor" className="text-primary-700 flex-shrink-0" />
                                                        )}
                                                    </div>
                                                    <p className="text-[12px] text-slate-500 mt-1">
                                                        {format.dateTime(new Date(notification.created_at), {
                                                            month: 'short',
                                                            day: 'numeric',
                                                            hour: '2-digit',
                                                            minute: '2-digit',
                                                        })}
                                                    </p>
                                                </div>
                                            </div>
                                        </Link>
                                    ))}
                                </div>
                            ) : (
                                isNotificationsLoading ? (
                                    <div className="p-8 text-center text-slate-500">
                                        <Spinner size="md" className="mx-auto mb-2" />
                                    </div>
                                ) : (
                                    <div className="p-8 text-center text-slate-500">
                                        <IconBell size={48} className="mx-auto mb-2 text-slate-300" aria-hidden="true" />
                                        <p className="text-[13px]">{t('empty')}</p>
                                    </div>
                                )
                            )}


                            {notificationsData?.items && notificationsData.items.length > 0 && (
                                <div className="p-3 border-t border-line bg-canvas">
                                    <Link
                                        href="/dashboard/notifications"
                                        className="block text-center text-sm text-primary-700 hover:text-primary-800"
                                        onClick={() => setIsOpen(false)}
                                    >
                                        {t('viewAllLong')}
                                    </Link>
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </div>
            )}
        </div>
    );
}
