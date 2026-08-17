'use client';

import { RoleProtectedRoute } from '@/components/auth/auth.component.role-protected-route';
import { RouteItems } from '@/components/dashboard/dashboard.constants.route-groups';
import { DashboardLayout } from '@/components/dashboard/dashboard.layout';
import { DataView, Pagination } from '@/ui/molecules';
import { IconSearch } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useUsers } from './users.api';
import { AddUserForm } from './users.component.add-user';
import { UsersList } from './users.component.list';
import { InvitationStatus, PlatformRole, UserFilterDto } from './users.types';

export default function UsersPage() {
    const t = useTranslations('dashboard.users');
    const [filters, setFilters] = useState<UserFilterDto>({});
    const [search, setSearch] = useState('');

    const { data, error, isLoading, refresh } = useUsers(filters);

    const handlePageChange = (page: number) => {
        setFilters(prev => ({ ...prev, page: page - 1 }));
    };

    const setFilter = (next: Partial<UserFilterDto>) => {
        setFilters((current) => ({ ...current, ...next, page: 0 }));
    };

    const hasFilters = !!(filters.search || filters.role || filters.status);

    const clearFilters = () => {
        setSearch('');
        setFilters({});
    };

    return (
        <RoleProtectedRoute allowedRoles={RouteItems.users.roles}>
            <DashboardLayout>
                <div className='flex grow flex-col gap-4 overflow-hidden'>
                    <header className='flex flex-wrap items-start justify-between gap-4 rounded-2xl bg-white p-4 lg:p-5'>
                        <div className='min-w-0 grow'>
                            <h1 className='text-xl font-bold text-slate-900 lg:text-2xl'>{t('title')}</h1>
                            <p className='mt-1 max-w-2xl text-sm leading-6 text-slate-600'>{t('intro')}</p>
                        </div>
                        <div className='shrink-0'>
                            <AddUserForm onSuccess={refresh} />
                        </div>
                    </header>

                    <section aria-label={t('filters.title')} className='rounded-2xl bg-white p-4 lg:p-5'>
                        <form
                            className='grid gap-3 lg:grid-cols-[minmax(16rem,1fr)_minmax(10rem,auto)_minmax(10rem,auto)_auto]'
                            onSubmit={(event) => {
                                event.preventDefault();
                                setFilter({ search: search.trim() || undefined });
                            }}
                        >
                            <div className='flex overflow-hidden rounded-xl border border-slate-200 focus-within:ring-1 focus-within:ring-slate-500'>
                                <label htmlFor='user-search' className='sr-only'>{t('filters.searchLabel')}</label>
                                <input
                                    id='user-search'
                                    type='search'
                                    value={search}
                                    onChange={(event) => setSearch(event.target.value)}
                                    placeholder={t('filters.searchPlaceholder')}
                                    className='min-w-0 flex-1 bg-transparent px-3 py-2.5 text-sm outline-none'
                                />
                                <button type='submit' className='px-3 text-slate-500 hover:bg-slate-50' aria-label={t('filters.searchAction')}>
                                    <IconSearch className='size-5' />
                                </button>
                            </div>

                            <label className='sr-only' htmlFor='role-filter'>{t('filters.roleLabel')}</label>
                            <select
                                id='role-filter'
                                value={filters.role ?? ''}
                                onChange={(event) => setFilter({ role: (event.target.value || undefined) as PlatformRole | undefined })}
                                className='rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:ring-1 focus:ring-slate-500'
                            >
                                <option value=''>{t('filters.allRoles')}</option>
                                <option value='admin'>{t('roles.admin')}</option>
                                <option value='user'>{t('roles.user')}</option>
                            </select>

                            <label className='sr-only' htmlFor='status-filter'>{t('filters.statusLabel')}</label>
                            <select
                                id='status-filter'
                                value={filters.status ?? ''}
                                onChange={(event) => setFilter({ status: (event.target.value || undefined) as InvitationStatus | undefined })}
                                className='rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:ring-1 focus:ring-slate-500'
                            >
                                <option value=''>{t('filters.allStatuses')}</option>
                                <option value={InvitationStatus.ACCEPTED}>{t('statuses.accepted')}</option>
                                <option value={InvitationStatus.PENDING}>{t('statuses.pending')}</option>
                                <option value={InvitationStatus.AWAITING_PROFILE_COMPLETION}>{t('statuses.awaiting_profile_completion')}</option>
                            </select>

                            {hasFilters && (
                                <button type='button' onClick={clearFilters} className='rounded-xl px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50'>
                                    {t('filters.clear')}
                                </button>
                            )}
                        </form>
                    </section>

                    <div className='grow overflow-auto rounded-2xl bg-white p-4 lg:p-5'>
                        {data?.meta && (
                            <p className='mb-3 text-sm text-slate-500'>
                                {t('results', { count: data.meta.total })}
                            </p>
                        )}
                        <DataView
                            data={data}
                            error={error}
                            isLoading={isLoading}
                            className='flex flex-col gap-4'
                            emptyMessage={t(hasFilters ? 'filteredEmpty' : 'empty')}
                            errorTitle={t('dataError.title')}
                            errorMessage={t('dataError.message')}
                            retryText={t('dataError.retry')}
                            isEmpty={(data) => !data?.items.length}
                            onRetry={refresh}
                        >
                            <UsersList users={data?.items ?? []} onChanged={refresh} />

                            {data?.meta && (
                                <div className="pt-6">
                                    <Pagination
                                        itemPerPage={filters.limit || 10}
                                        page={(filters.page || 0) + 1} // Convert 0-based to 1-based for display
                                        totalCount={data.meta.total}
                                        onNavigate={(page) => {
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
        </RoleProtectedRoute>
    );
}
