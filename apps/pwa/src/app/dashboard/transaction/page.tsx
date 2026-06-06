'use client';

import { RoleProtectedRoute } from '@/components/auth/auth.component.role-protected-route';
import { useAuth } from '@/components/auth/auth.context.provider';
import { RouteItems } from '@/components/dashboard/dashboard.constants.route-groups';
import { DashbaordLayout } from '@/components/dashboard/dashboard.layout';
import { Button } from '@/ui/atoms';
import { DataView, Pagination } from '@/ui/molecules';
import { IconReceipt2, IconRefresh } from '@tabler/icons-react';
import { useState } from 'react';
import { useTransactions } from './transaction.api';
import { TransactionCard } from './transaction.component.card';
import { TransactionDetailModal } from './transaction.component.detail-modal';
import { TransactionFilters, TransactionFilters as TransactionFiltersType } from './transaction.component.filters';
import { Transaction, TransactionFilterDto } from './transaction.types';

const defaultFilters: TransactionFilterDto = {
    page: 0,
    limit: 10,
    sortBy: 'created_at',
    sortOrder: 'DESC',
};

export default function TransactionsPage() {
    const [filters, setFilters] = useState<TransactionFilterDto>({
        ...defaultFilters,
    });
    const [selectedTransaction, setSelectedTransaction] = useState<Transaction | null>(null);
    const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);

    const { selectedRole } = useAuth();
    const orgId = selectedRole?.organization || null;
    const { data, error, isLoading, refresh } = useTransactions({ ...filters, organizationId: orgId || null });

    const handlePageChange = (page: number) => {
        setFilters(prev => ({ ...prev, page: page - 1 }));
    };

    const handleFilterChange = (newFilters: TransactionFiltersType) => {
        setFilters(prev => ({
            ...prev,
            ...newFilters,
            page: 0, // Reset to first page when filters change
        }));
    };

    const handleTransactionClick = (transaction: Transaction) => {
        setSelectedTransaction(transaction);
        setIsDetailModalOpen(true);
    };

    const handleCloseDetailModal = () => {
        setIsDetailModalOpen(false);
        setTimeout(() => setSelectedTransaction(null), 300);
    };

    return (
        <RoleProtectedRoute allowedRoles={RouteItems.transactions.roles}>
            <DashbaordLayout>
                <div className='space-y-4 grow flex flex-col overflow-hidden'>
                    {/* Header */}
                    <div className='p-6 rounded-2xl bg-gradient-to-br from-white to-slate-50 border border-slate-200 shadow-sm'>
                        <div className='flex items-center gap-4 justify-between'>
                            <div className='flex items-center gap-3'>
                                <div className='p-2.5 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-xl shadow-lg shadow-indigo-200'>
                                    <IconReceipt2 className='w-6 h-6 text-white' />
                                </div>
                                <div>
                                    <h1 className='text-2xl font-bold text-slate-900'>تراکنش‌ها</h1>
                                    {data?.meta && (
                                        <p className='text-sm text-slate-500 mt-0.5'>
                                            {new Intl.NumberFormat('fa-IR').format(data.meta.total)} تراکنش
                                        </p>
                                    )}
                                </div>
                            </div>

                            <Button
                                variant='ghost'
                                onClick={refresh}
                                className='hover:bg-slate-100'
                            >
                                <IconRefresh className='w-5 h-5' />
                            </Button>
                        </div>
                    </div>

                    {/* Filters */}
                    <div className='bg-white rounded-2xl p-4 border border-slate-200 shadow-sm'>
                        <TransactionFilters
                            onFilterChange={handleFilterChange}
                            activeFilters={{
                                search: filters.search,
                                type: filters.type,
                                status: filters.status,
                            }}
                        />
                    </div>

                    {/* Transactions List */}
                    <div className='flex-1 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col'>
                        <DataView
                            data={data?.items}
                            error={error}
                            isLoading={isLoading}
                            className='overflow-auto p-4'
                            emptyMessage='هیچ تراکنشی برای نمایش وجود ندارد'
                            isEmpty={(data) => !data?.length}
                            onRetry={refresh}
                        >
                            <div className="space-y-3">
                                {data?.items.map((transaction) => (
                                    <TransactionCard
                                        key={transaction.id}
                                        transaction={transaction}
                                        onClick={() => handleTransactionClick(transaction)}
                                    />
                                ))}
                            </div>

                            {data?.meta && data.meta.pageCount > 1 && (
                                <div className="pt-6">
                                    <Pagination
                                        itemPerPage={filters.limit || 10}
                                        page={(filters.page || 0) + 1}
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

                {/* Transaction Detail Modal */}
                <TransactionDetailModal
                    transaction={selectedTransaction}
                    isOpen={isDetailModalOpen}
                    onClose={handleCloseDetailModal}
                />
            </DashbaordLayout>
        </RoleProtectedRoute>
    );
}
