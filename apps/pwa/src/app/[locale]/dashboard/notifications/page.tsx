'use client';

import ProtectedRoute from '@/components/auth/auth.component.protected-route';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { Input } from '@/ui/atoms';
import { Pagination } from '@/ui/molecules';
import { DataView } from '@/ui/molecules/dataView/ui.data-view';
import { IconBellRinging, IconCheck, IconSearch } from '@tabler/icons-react';
import { debounce } from 'lodash';
import { Link } from '@/i18n/i18n.navigation';
import { useFormatter, useTranslations } from 'next-intl';
import { useCallback, useState } from 'react';
import {
    markAllAsRead,
    markAsRead,
    markAsUnread,
    refreshNotifications,
    useNotifications,
    useUnreadCount,
} from './notifications.api';
import { renderEventIcon, useNotificationBody } from './notifications.presentation';
import { NotificationResponse, NotificationsFilters } from './notifications.types';

/** The two states the data actually supports, unlike the category it replaced. */
type ReadFilter = 'all' | 'unread';

export default function NotificationsPage() {
    const t = useTranslations('dashboard.notifications');
    const format = useFormatter();
    const [searchText, setSearchText] = useState<string | undefined>();
    const [readFilter, setReadFilter] = useState<ReadFilter>('all');

    const [filters, setFilters] = useState<NotificationsFilters>({
        limit: 10,
        page: 0,
        text: searchText,
    });

    const debouncedSearch = useCallback(
        debounce((text: string | undefined) => {
            setFilters(prev => ({ ...prev, text, page: 0 }));
        }, 500),
        []
    );

    const { data, error, isLoading } = useNotifications(filters);
    // One number for one concept: the header and the bell badge read the same
    // endpoint, so they cannot diverge past the first page.
    const { data: unreadData } = useUnreadCount();
    const unreadCount = unreadData?.count ?? 0;

    const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const value = e.target.value || undefined;
        setSearchText(value);
        debouncedSearch(value);
    };

    const handleReadFilterChange = (next: ReadFilter) => {
        setReadFilter(next);
        setFilters(prev => ({
            ...prev,
            isRead: next === 'unread' ? false : undefined,
            page: 0,
        }));
    };

    const handlePageChange = (page: number) => {
        setFilters(prev => ({ ...prev, page: page - 1 }));
    };

    const handleMarkAsRead = async (notificationId: number, isRead: boolean) => {
        try {
            if (isRead) {
                await markAsUnread(notificationId);
            } else {
                await markAsRead(notificationId);
            }
            await refreshNotifications();
        } catch (error) {
            console.error('Failed to update notification:', error);
        }
    };

    const handleMarkAllAsRead = async () => {
        try {
            await markAllAsRead();
            await refreshNotifications();
        } catch (error) {
            console.error('Failed to mark all as read:', error);
        }
    };

    const readFilters: { id: ReadFilter; label: string }[] = [
        { id: 'all', label: t('filters.all') },
        { id: 'unread', label: t('filters.unread') },
    ];

    const items = data?.items ?? [];

    return (
        <ProtectedRoute>
            <DashboardLayout>
                <div className='flex flex-col gap-4 grow overflow-hidden'>
                    {/* Header */}
                    <div className='rounded-2xl border border-slate-200/80 bg-gradient-to-b from-slate-50 to-white px-4 py-3 lg:px-6 lg:py-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between shadow-[0_18px_45px_rgba(15,23,42,0.06)]'>
                        <div className='flex items-center gap-3'>
                            <div className='mt-0.5 flex h-9 w-9 items-center justify-center rounded-full bg-slate-900 text-slate-50 shadow-sm'>
                                <IconBellRinging size={18} aria-hidden='true' />
                            </div>

                            <div className='flex flex-wrap items-center gap-2'>
                                <h1 className='text-sm font-semibold text-slate-900 lg:text-base'>{t('title')}</h1>
                                {unreadCount > 0 && (
                                    <span className='rounded-full bg-slate-900 px-2 py-0.5 text-[11px] font-medium text-white/90'>
                                        {t('newCount', { count: format.number(unreadCount) })}
                                    </span>
                                )}
                            </div>
                        </div>
                        <div className='flex flex-col-reverse items-stretch gap-2 sm:flex-row sm:items-center sm:justify-end'>
                            <button
                                onClick={handleMarkAllAsRead}
                                className='inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-medium text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 active:bg-slate-100'
                            >
                                <IconCheck size={14} className='text-emerald-500' aria-hidden='true' />
                                {t('markAllRead')}
                            </button>
                        </div>
                    </div>

                    {/* Toolbar */}
                    <div className='flex flex-col gap-2.5 rounded-2xl border z-10 border-slate-200/80 bg-white/80 px-3 py-2.5 backdrop-blur-sm lg:flex-row lg:items-center lg:justify-between lg:px-4 lg:py-3'>
                        <div className='w-full lg:max-w-sm'>
                            <Input
                                placeholder={t('searchPlaceholder')}
                                icon={<IconSearch size={18} />}
                                value={searchText || ''}
                                onChange={handleSearchChange}
                            />
                        </div>
                        <div className='flex items-center gap-1.5 lg:justify-end' role='group' aria-label={t('filters.label')}>
                            {readFilters.map(item => {
                                const isActive = readFilter === item.id;
                                return (
                                    <button
                                        key={item.id}
                                        type='button'
                                        onClick={() => handleReadFilterChange(item.id)}
                                        aria-pressed={isActive}
                                        className={`rounded-full border px-3 py-1.5 text-[11px] font-medium shadow-sm transition ${isActive
                                            ? 'border-slate-900 bg-slate-900 text-slate-50'
                                            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                                            }`}
                                    >
                                        {item.label}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* Content */}
                    <div className='relative flex min-h-0 grow flex-col rounded-2xl border border-slate-200/80 bg-white/90 p-0.5 shadow-[0_22px_65px_rgba(15,23,42,0.06)]'>
                        <div className='flex items-center justify-between border-b border-slate-100 px-4 py-2.5 text-[11px] text-slate-400'>
                            <span>{t('list')}</span>
                            <span className='hidden gap-1 sm:inline-flex'>
                                <span>{t('newestFirst')}</span>
                                <span className='h-1 w-1 rounded-full bg-slate-300' />
                                <span>
                                    {data?.meta?.total
                                        ? t('eventCount', { count: format.number(data.meta.total) })
                                        : t('noData')}
                                </span>
                            </span>
                        </div>

                        <DataView
                            data={items}
                            error={error}
                            isLoading={isLoading}
                            className='flex grow flex-col overflow-hidden'
                            isEmpty={list => !list || list.length === 0}
                            emptyMessage={t('empty')}
                            variant='inline'
                        >
                            <div className='flex grow flex-col overflow-hidden'>
                                <div className='flex min-h-0 grow flex-col gap-1.5 overflow-auto px-2 py-2.5 lg:px-3 lg:py-3'>
                                    {items.map((notification: NotificationResponse) => (
                                        <NotificationRow
                                            key={notification.id}
                                            notification={notification}
                                            onToggleRead={handleMarkAsRead}
                                        />
                                    ))}
                                </div>
                            </div>

                            {data?.meta && data.meta.total > (filters.limit || 10) && (
                                <div className='border-t border-slate-100 px-3 py-2.5 lg:px-4 lg:py-3'>
                                    <Pagination
                                        itemPerPage={filters.limit || 10}
                                        page={(filters.page || 0) + 1}
                                        totalCount={data.meta.total}
                                        onNavigate={page => {
                                            handlePageChange(page);
                                            return '#';
                                        }}
                                    />
                                </div>
                            )}
                        </DataView>
                    </div>
                </div>
            </DashboardLayout>
        </ProtectedRoute>
    );
}

function NotificationRow({
    notification,
    onToggleRead,
}: {
    notification: NotificationResponse;
    onToggleRead: (id: number, isRead: boolean) => void;
}) {
    const t = useTranslations('dashboard.notifications');
    const format = useFormatter();
    const notificationBody = useNotificationBody();
    const created = new Date(notification.created_at);
    const toggleLabel = notification.isRead ? t('markUnread') : t('markRead');
    // The event in the reader's language, not the Persian sentence frozen into
    // the row. Same map as the bell, so the two surfaces cannot disagree.
    const body = notificationBody(notification);

    return (
        <article
            className={`group flex items-start gap-3 rounded-2xl border px-3 py-2.5 text-[13px] transition-all ${notification.isRead
                ? 'border-slate-100 bg-white hover:border-slate-200 hover:bg-slate-50/60'
                : 'border-slate-900/10 bg-slate-900/[0.01] hover:border-slate-900/20 hover:bg-slate-900/[0.03]'
                }`}
        >
            <div
                className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${notification.isRead ? 'bg-slate-50 text-slate-400' : 'bg-slate-900/5 text-slate-700'
                    }`}
                aria-hidden='true'
            >
                {renderEventIcon(notification.event, { size: 18 })}
            </div>

            <div className='flex min-w-0 flex-1 flex-col gap-0.5'>
                <div
                    className={`leading-snug ${notification.isRead ? 'font-normal text-slate-700' : 'font-medium text-slate-900'
                        }`}
                >
                    {notification.link ? (
                        <Link
                            href={notification.link}
                            onClick={() => {
                                if (!notification.isRead) onToggleRead(notification.id, false);
                            }}
                            className='transition-colors hover:text-slate-900 hover:underline hover:underline-offset-4'
                        >
                            {body}
                        </Link>
                    ) : (
                        body
                    )}
                </div>
                <time dateTime={notification.created_at} className='text-[11px] text-slate-400'>
                    {format.relativeTime(created, new Date())}
                </time>
            </div>

            <button
                type='button'
                onClick={() => onToggleRead(notification.id, notification.isRead)}
                aria-label={toggleLabel}
                title={toggleLabel}
                className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition ${notification.isRead
                    ? 'border-slate-200 bg-white text-slate-400 hover:border-slate-300 hover:text-slate-600'
                    : 'border-slate-900/20 bg-slate-900 text-white hover:border-slate-900 hover:bg-black'
                    }`}
            >
                {notification.isRead ? (
                    <IconCheck size={14} aria-hidden='true' />
                ) : (
                    <span className='h-2.5 w-2.5 rounded-full border border-current' aria-hidden='true' />
                )}
            </button>
        </article>
    );
}
