'use client';

import { Modal } from '@/ui/atoms';
import { IconX, IconReceipt, IconBuildingBank, IconCheck, IconAlertCircle, IconClock } from '@tabler/icons-react';
import {
    Transaction,
    transactionStatusMap,
    transactionTypeMap,
    orderStatusMap,
    TransactionStatus
} from './transaction.types';

interface TransactionDetailModalProps {
    transaction: Transaction | null;
    isOpen: boolean;
    onClose: () => void;
}

export function TransactionDetailModal({ transaction, isOpen, onClose }: TransactionDetailModalProps) {
    if (!transaction) return null;

    const formatAmount = (amount: number) => {
        return new Intl.NumberFormat('fa-IR').format(amount);
    };

    const formatDate = (date: string) => {
        return new Date(date).toLocaleDateString('fa-IR', {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    };

    const getStatusIcon = () => {
        switch (transaction.status) {
            case TransactionStatus.SUCCESSFUL:
                return <IconCheck className="w-5 h-5 text-green-600" />;
            case TransactionStatus.FAILED:
                return <IconAlertCircle className="w-5 h-5 text-red-600" />;
            case TransactionStatus.PENDING:
            case TransactionStatus.PROCESSING:
                return <IconClock className="w-5 h-5 text-amber-600" />;
            default:
                return <IconReceipt className="w-5 h-5 text-gray-600" />;
        }
    };

    const getStatusColor = () => {
        switch (transaction.status) {
            case TransactionStatus.SUCCESSFUL:
                return 'bg-green-50 text-green-700 border-green-200';
            case TransactionStatus.FAILED:
                return 'bg-red-50 text-red-700 border-red-200';
            case TransactionStatus.PENDING:
            case TransactionStatus.PROCESSING:
                return 'bg-amber-50 text-amber-700 border-amber-200';
            default:
                return 'bg-gray-50 text-gray-700 border-gray-200';
        }
    };

    const getTransactionPurpose = () => {
        if (transaction.isWalletTopUp) {
            return 'شارژ کیف پول';
        }
        if (transaction.subscriptionPlanName) {
            return `خرید اشتراک ${transaction.subscriptionPlanName}`;
        }
        return transaction.description || transactionTypeMap[transaction.type];
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} className='!min-h-max'>
            {/* Header */}
            <div className="flex flex-row justify-between items-center bg-gradient-to-br from-slate-50 to-slate-100 p-4 border-b border-slate-200">
                <div className="flex items-start gap-4">
                    <div className="p-3 bg-white rounded-2xl shadow-sm">
                        <IconReceipt className="w-8 h-8 text-slate-700" />
                    </div>
                    <div className="flex-1">
                        <h2 className="text-2xl font-bold text-slate-900 mb-1">
                            جزئیات تراکنش
                        </h2>
                        <p className="text-sm text-slate-600">
                            شماره پیگیری: {transaction.id}
                        </p>
                    </div>
                </div>
                <button
                    onClick={onClose}
                    className="p-2 rounded-full hover:bg-slate-200 transition-colors"
                >
                    <IconX className="w-5 h-5 text-slate-600" />
                </button>
            </div>

            <div className='flex'>
                {/* Content */}
                <div className="p-6 space-y-6 max-h-[70vh] overflow-y-auto w-full">
                    {/* Status Card */}
                    <div className={`p-4 rounded-2xl border ${getStatusColor()}`}>
                        <div className="flex items-center gap-3">
                            {getStatusIcon()}
                            <div>
                                <div className="font-semibold">
                                    {transactionStatusMap[transaction.status]}
                                </div>
                                <div className="text-sm opacity-80">
                                    {transaction.completedAt
                                        ? `تکمیل شده در ${formatDate(transaction.completedAt)}`
                                        : formatDate(transaction.created_at)
                                    }
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Amount Card */}
                    <div className="bg-gradient-to-br from-indigo-50 to-purple-50 rounded-2xl p-6 border border-indigo-100">
                        <div className="text-sm text-indigo-600 mb-2">مبلغ تراکنش</div>
                        <div className="text-4xl font-bold text-slate-900">
                            {formatAmount(transaction.amount)}
                            <span className="text-2xl text-slate-600 mr-2">تومان</span>
                        </div>
                    </div>

                    {/* Transaction Details */}
                    <div className="space-y-3">
                        <DetailRow label="نوع تراکنش" value={transactionTypeMap[transaction.type]} />
                        <DetailRow label="منظور تراکنش" value={getTransactionPurpose()} />

                        {transaction.orderId && (
                            <DetailRow label="شماره سفارش" value={transaction.orderId.toString()} />
                        )}

                        {transaction.orderStatus && (
                            <DetailRow label="وضعیت سفارش" value={orderStatusMap[transaction.orderStatus]} />
                        )}

                        {transaction.subscriptionPlanTier && (
                            <DetailRow label="سطح اشتراک" value={transaction.subscriptionPlanTier.toUpperCase()} />
                        )}
                    </div>

                    {/* Payment Gateway Info */}
                    {transaction.gatewayName && (
                        <div className="bg-slate-50 rounded-2xl p-4 space-y-3">
                            <div className="flex items-center gap-2 text-slate-700 font-semibold mb-3">
                                <IconBuildingBank className="w-5 h-5" />
                                <span>اطلاعات درگاه پرداخت</span>
                            </div>

                            <DetailRow label="درگاه" value={transaction.gatewayName} />

                            {transaction.gatewayTransactionId && (
                                <DetailRow
                                    label="شناسه تراکنش"
                                    value={transaction.gatewayTransactionId}
                                    mono
                                />
                            )}

                            {transaction.gatewayRefId && (
                                <DetailRow
                                    label="کد رهگیری"
                                    value={transaction.gatewayRefId}
                                    mono
                                />
                            )}

                            {transaction.cardNumber && (
                                <DetailRow
                                    label="شماره کارت"
                                    value={maskCardNumber(transaction.cardNumber)}
                                    mono
                                />
                            )}

                            {transaction.cardHolderName && (
                                <DetailRow label="نام دارنده کارت" value={transaction.cardHolderName} />
                            )}

                            {transaction.responseMessage && (
                                <DetailRow label="پیام بانک" value={transaction.responseMessage} />
                            )}
                        </div>
                    )}

                    {/* Timestamps */}
                    <div className="bg-slate-50 rounded-2xl p-4 space-y-3">
                        <div className="flex items-center gap-2 text-slate-700 font-semibold mb-3">
                            <IconClock className="w-5 h-5" />
                            <span>زمان‌بندی</span>
                        </div>

                        <DetailRow label="تاریخ ایجاد" value={formatDate(transaction.created_at)} />
                        <DetailRow label="آخرین به‌روزرسانی" value={formatDate(transaction.updated_at)} />

                        {transaction.completedAt && (
                            <DetailRow label="تاریخ تکمیل" value={formatDate(transaction.completedAt)} />
                        )}
                    </div>
                </div>
            </div>

            {/* Footer Actions */}
            <div className="p-6 bg-slate-50 border-t border-slate-200">
                <button
                    onClick={onClose}
                    className="w-full px-6 py-3 bg-gradient-to-r from-indigo-600 to-purple-600 text-white rounded-xl font-semibold hover:from-indigo-700 hover:to-purple-700 transition-all shadow-lg shadow-indigo-200"
                >
                    بستن
                </button>
            </div>

        </Modal>
    );
}

interface DetailRowProps {
    label: string;
    value: string;
    mono?: boolean;
}

function DetailRow({ label, value, mono }: DetailRowProps) {
    return (
        <div className="flex items-center justify-between py-2 border-b border-slate-100 last:border-0">
            <span className="text-sm text-slate-500">{label}</span>
            <span className={`text-sm font-semibold text-slate-900 ${mono ? 'font-mono' : ''}`}>
                {value}
            </span>
        </div>
    );
}

function maskCardNumber(cardNumber: string): string {
    if (cardNumber.length < 4) return cardNumber;
    const last4 = cardNumber.slice(-4);
    const masked = cardNumber.slice(0, -4).replace(/\d/g, '*');
    return `${masked}${last4}`;
}
