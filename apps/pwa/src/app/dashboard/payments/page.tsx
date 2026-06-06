'use client';

import { RoleProtectedRoute } from '@/components/auth/auth.component.role-protected-route';
import { RouteItems } from '@/components/dashboard/dashboard.constants.route-groups';
import { DashbaordLayout } from '@/components/dashboard/dashboard.layout';
import { Button, Card, CardContent, Dropdown } from '@/ui/atoms';
import { DataView, Pagination } from '@/ui/molecules';
import {
    IconCheck,
    IconX,
    IconEye,
    IconUser,
    IconCalendar,
    IconCreditCard,
    IconFileText,
    IconClock,
    IconDownload
} from '@tabler/icons-react';
import { useState } from 'react';
import { usePaymentReceipts } from './payments.api';
import { VerifyPaymentReceiptModal } from './payments.component.verify-receipt';
import {
    PaymentReceiptFilterDto,
    PaymentReceiptStatus,
    PaymentMethod,
    paymentMethodNames,
    paymentReceiptStatusNames,
    PaymentReceipt
} from './payments.types';

export default function PaymentReceiptsPage() {
    const [filters, setFilters] = useState<PaymentReceiptFilterDto>({
        page: 1,
        limit: 10,
    });

    const [selectedReceiptId, setSelectedReceiptId] = useState<number | null>(null);
    const [updateAction, setUpdateAction] = useState<PaymentReceiptStatus.APPROVED | PaymentReceiptStatus.REJECTED | PaymentReceiptStatus.REQUIRES_REVIEW | null>(null);
    const [selectedReceipt, setSelectedReceipt] = useState<PaymentReceipt | null>(null);

    const { data, error, isLoading, refresh } = usePaymentReceipts(filters);

    const handlePageChange = (page: number) => {
        setFilters(prev => ({ ...prev, page: page - 1 }));
    };

    const handleStatusChange = (status: PaymentReceiptStatus | null) => {
        setFilters(prev => ({
            ...prev,
            status: status ?? null,
            page: 1
        }));
    };

    const handleMethodChange = (method: PaymentMethod | null) => {
        setFilters(prev => ({
            ...prev,
            paymentMethod: method ?? null,
            page: 1
        }));
    };

    const handleUpdateReceipt = (receipt: PaymentReceipt, action: PaymentReceiptStatus.APPROVED | PaymentReceiptStatus.REJECTED | PaymentReceiptStatus.REQUIRES_REVIEW) => {
        setSelectedReceiptId(receipt.id);
        setSelectedReceipt(receipt);
        setUpdateAction(action);
    };

    const statusOptions: { label: string; value: null | PaymentReceiptStatus }[] = [
        { label: 'همه', value: null },
        { label: 'در انتظار', value: PaymentReceiptStatus.PENDING },
        { label: 'تایید شده', value: PaymentReceiptStatus.APPROVED },
        { label: 'رد شده', value: PaymentReceiptStatus.REJECTED },
        { label: 'نیاز به بررسی', value: PaymentReceiptStatus.REQUIRES_REVIEW }
    ];

    const methodOptions: { label: string; value: null | PaymentMethod }[] = [
        { label: 'همه روش‌ها', value: null },
        { label: 'کارت به کارت', value: PaymentMethod.CARD_TO_CARD },
        { label: 'واریز بانکی', value: PaymentMethod.BANK_DEPOSIT },
        { label: 'زیبال', value: PaymentMethod.ZIBAL },
        { label: 'جیبیت', value: PaymentMethod.JIBIT },
        { label: 'تستی', value: PaymentMethod.MOCK }
    ];

    const getStatusBadgeClass = (status: PaymentReceiptStatus) => {
        switch (status) {
            case PaymentReceiptStatus.PENDING:
                return 'bg-amber-100 text-amber-700';
            case PaymentReceiptStatus.APPROVED:
                return 'bg-green-100 text-green-700';
            case PaymentReceiptStatus.REJECTED:
                return 'bg-red-100 text-red-700';
            case PaymentReceiptStatus.REQUIRES_REVIEW:
                return 'bg-blue-100 text-blue-700';
            default:
                return 'bg-slate-100 text-slate-700';
        }
    };

    const getMethodBadgeClass = (method: PaymentMethod) => {
        switch (method) {
            case PaymentMethod.CARD_TO_CARD:
                return 'bg-green-100 text-green-700';
            case PaymentMethod.BANK_DEPOSIT:
                return 'bg-purple-100 text-purple-700';
            case PaymentMethod.ZIBAL:
                return 'bg-indigo-100 text-indigo-700';
            case PaymentMethod.JIBIT:
                return 'bg-blue-100 text-blue-700';
            case PaymentMethod.MOCK:
                return 'bg-gray-100 text-gray-700';
            default:
                return 'bg-slate-100 text-slate-700';
        }
    };

    return (
        <RoleProtectedRoute allowedRoles={RouteItems.paymentReceipts.roles}>
            <DashbaordLayout>
                <div className='space-y-3 grow flex flex-col overflow-hidden'>
                    <div className='p-4 rounded-2xl bg-white flex items-center gap-4 justify-between'>
                        <div className='font-bold grow'>مدیریت فیش‌های پرداخت</div>
                        <div className='flex items-center gap-2'>
                            <Dropdown
                                size='sm'
                                variant='outline'
                                items={methodOptions}
                                value={filters.paymentMethod}
                                onChange={handleMethodChange}
                                placeholder="روش پرداخت"
                                buttonClassName='pr-3 w-40'
                            />
                            <Dropdown
                                size='sm'
                                variant='outline'
                                items={statusOptions}
                                value={filters.status}
                                onChange={handleStatusChange}
                                placeholder="وضعیت"
                                buttonClassName='pr-3 w-40'
                            />
                        </div>
                    </div>
                    <div className='p-4 rounded-2xl bg-white grow flex flex-col overflow-hidden'>
                        <DataView
                            data={data}
                            error={error}
                            isLoading={isLoading}
                            className='overflow-auto flex flex-col gap-4'
                            emptyMessage='هیچ فیش پرداختی وجود ندارد'
                            isEmpty={(data) => !data?.items.length}
                            onRetry={refresh}
                        >
                            {data?.items?.map((receipt) => (
                                <Card key={receipt.id} className="border">
                                    <CardContent className="p-6">
                                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                                            {/* Receipt Info Section */}
                                            <div className="lg:col-span-3 space-y-2">
                                                <div className="flex items-center gap-2 mb-3">
                                                    <IconFileText size={16} className="text-slate-400" />
                                                    <div className="text-xs font-medium text-slate-500 uppercase tracking-wide">
                                                        فیش #{receipt.id}
                                                    </div>
                                                </div>
                                                <div className="space-y-2">
                                                    <div className="font-semibold text-slate-700">
                                                        {receipt.clientReferenceNumber}
                                                    </div>
                                                    <div className="flex items-center gap-2 text-xs text-slate-400">
                                                        <IconCalendar size={14} />
                                                        {new Date(receipt.createdAt).toLocaleDateString('fa-IR')}
                                                    </div>
                                                    {receipt.userName && (
                                                        <div className="flex items-center gap-2 text-xs text-slate-600">
                                                            <IconUser size={14} />
                                                            {receipt.userName}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>

                                            {/* Amount Section */}
                                            <div className="lg:col-span-2">
                                                <div className="flex items-center gap-2 mb-3">
                                                    <IconCreditCard size={16} className="text-slate-400" />
                                                    <div className="text-xs font-medium text-slate-500 uppercase tracking-wide">
                                                        مبلغ
                                                    </div>
                                                </div>
                                                <div className="text-xl font-bold text-slate-800">
                                                    {new Intl.NumberFormat('fa-IR').format(receipt.amount)}
                                                    <span className="text-sm font-normal text-slate-500 mr-2">تومان</span>
                                                </div>
                                                {receipt.verifiedAmount && receipt.verifiedAmount !== receipt.amount && (
                                                    <div className="text-sm text-green-600 mt-1">
                                                        تایید شده: {new Intl.NumberFormat('fa-IR').format(receipt.verifiedAmount)} تومان
                                                    </div>
                                                )}
                                            </div>

                                            {/* Payment Details Section */}
                                            <div className="lg:col-span-4">
                                                <div className="flex items-center gap-2 mb-3">
                                                    <IconClock size={16} className="text-slate-400" />
                                                    <div className="text-xs font-medium text-slate-500 uppercase tracking-wide">
                                                        جزئیات پرداخت
                                                    </div>
                                                </div>
                                                <div className="space-y-2">
                                                    <div className="flex justify-between items-center py-1">
                                                        <span className="text-xs text-slate-500">روش پرداخت:</span>
                                                        <span className={`text-xs px-2 py-1 rounded-full font-medium ${getMethodBadgeClass(receipt.paymentMethod)}`}>
                                                            {paymentMethodNames[receipt.paymentMethod]}
                                                        </span>
                                                    </div>
                                                    {receipt.referenceNumber && (
                                                        <div className="flex justify-between items-center py-1">
                                                            <span className="text-xs text-slate-500">شماره مرجع:</span>
                                                            <span className="text-sm font-mono text-slate-700">
                                                                {receipt.referenceNumber}
                                                            </span>
                                                        </div>
                                                    )}
                                                    {receipt.paymentDate && (
                                                        <div className="flex justify-between items-center py-1">
                                                            <span className="text-xs text-slate-500">تاریخ پرداخت:</span>
                                                            <span className="text-sm text-slate-700">
                                                                {new Date(receipt.paymentDate).toLocaleDateString('fa-IR')}
                                                            </span>
                                                        </div>
                                                    )}
                                                    {receipt.description && (
                                                        <div className="py-1">
                                                            <span className="text-xs text-slate-500">توضیحات:</span>
                                                            <p className="text-sm text-slate-700 mt-1">{receipt.description}</p>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>

                                            {/* Status and Actions Section */}
                                            <div className="lg:col-span-3 flex flex-col items-end gap-3">
                                                <div
                                                    className={`px-3 py-1.5 rounded-full ${getStatusBadgeClass(receipt.status)} text-xs font-semibold`}
                                                >
                                                    {paymentReceiptStatusNames[receipt.status]}
                                                </div>

                                                {receipt.receiptFileUrl && (
                                                    <a
                                                        href={receipt.receiptFileUrl}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="flex items-center gap-2 text-blue-600 hover:text-blue-800 text-sm"
                                                    >
                                                        <IconDownload size={16} />
                                                        مشاهده فیش
                                                    </a>
                                                )}

                                                {receipt.verificationNotes && (
                                                    <div className="text-xs text-slate-600 bg-slate-50 p-2 rounded">
                                                        <strong>یادداشت:</strong> {receipt.verificationNotes}
                                                    </div>
                                                )}

                                                {receipt.rejectionReason && (
                                                    <div className="text-xs text-red-600 bg-red-50 p-2 rounded">
                                                        <strong>دلیل رد:</strong> {receipt.rejectionReason}
                                                    </div>
                                                )}
                                            </div>


                                            {receipt.status === PaymentReceiptStatus.PENDING && (
                                                <div className="lg:col-span-12 grid grid-cols-1 lg:grid-cols-3 gap-2 w-full">
                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        className="border-green-500 text-green-500 hover:bg-green-500 hover:text-white w-full"
                                                        onClick={() => handleUpdateReceipt(receipt, PaymentReceiptStatus.APPROVED)}
                                                    >
                                                        <IconCheck size={16} />
                                                        تایید
                                                    </Button>
                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        className="border-red-500 text-red-500 hover:bg-red-500 hover:text-white w-full"
                                                        onClick={() => handleUpdateReceipt(receipt, PaymentReceiptStatus.REJECTED)}
                                                    >
                                                        <IconX size={16} />
                                                        رد
                                                    </Button>
                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        className="border-blue-500 text-blue-500 hover:bg-blue-500 hover:text-white w-full"
                                                        onClick={() => handleUpdateReceipt(receipt, PaymentReceiptStatus.REQUIRES_REVIEW)}
                                                    >
                                                        <IconEye size={16} />
                                                        نیاز به بررسی
                                                    </Button>
                                                </div>
                                            )}
                                        </div>
                                    </CardContent>
                                </Card>
                            ))}

                            {data?.meta && (
                                <div className="pt-6">
                                    <Pagination
                                        itemPerPage={filters.limit || 10}
                                        page={(filters.page ?? 1) + 1} // Convert 0-based to 1-based for display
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

                {updateAction && selectedReceipt && (
                    <VerifyPaymentReceiptModal
                        isOpen={!!selectedReceiptId}
                        receiptId={selectedReceipt.id}
                        clientReferenceId={selectedReceipt.clientReferenceNumber}
                        action={updateAction}
                        method={selectedReceipt.paymentMethod}
                        currentAmount={selectedReceipt.amount}
                        receiptFileUrl={selectedReceipt.receiptFileUrl}
                        onClose={() => {
                            setSelectedReceiptId(null);
                            setUpdateAction(null);
                            setSelectedReceipt(null);
                        }}
                        onSuccess={() => {
                            setSelectedReceiptId(null);
                            setUpdateAction(null);
                            setSelectedReceipt(null);
                            refresh();
                        }}
                    />
                )}
            </DashbaordLayout>
        </RoleProtectedRoute>
    );
}
