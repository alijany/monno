'use client';

import { IconReceipt, IconWallet, IconCrown, IconArrowRight } from '@tabler/icons-react';
import {
    Transaction,
    transactionStatusBadgeMap,
    transactionStatusMap,
    transactionTypeMap,
    TransactionType
} from './transaction.types';

interface TransactionCardProps {
    transaction: Transaction;
    onClick: () => void;
}

export function TransactionCard({ transaction, onClick }: TransactionCardProps) {
    const formatAmount = (amount: number) => {
        return new Intl.NumberFormat('fa-IR').format(amount);
    };

    const formatDate = (date: string) => {
        return new Date(date).toLocaleDateString('fa-IR', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
        });
    };

    const getIcon = () => {
        if (transaction.isWalletTopUp) {
            return <IconWallet className="w-6 h-6 text-indigo-600" />;
        }
        if (transaction.subscriptionPlanName) {
            return <IconCrown className="w-6 h-6 text-purple-600" />;
        }
        return <IconReceipt className="w-6 h-6 text-slate-600" />;
    };

    const getStatusBadge = () => (
        <span className={`px-3 py-1 text-xs font-semibold rounded-full border ${transactionStatusBadgeMap[transaction.status]}`}>
            {transactionStatusMap[transaction.status]}
        </span>
    );

    const getTransactionTitle = () => {
        if (transaction.isWalletTopUp) {
            return 'شارژ کیف پول';
        }
        if (transaction.subscriptionPlanName) {
            return `خرید اشتراک ${transaction.subscriptionPlanName}`;
        }
        return transaction.description || transactionTypeMap[transaction.type];
    };

    const getAmountColor = () => {
        switch (transaction.type) {
            case TransactionType.REFUND:
            case TransactionType.BONUS:
                return 'text-green-600';
            case TransactionType.FEE:
                return 'text-red-600';
            default:
                return 'text-slate-900';
        }
    };

    const getAmountPrefix = () => {
        switch (transaction.type) {
            case TransactionType.REFUND:
            case TransactionType.BONUS:
                return '+';
            default:
                return '';
        }
    };

    return (
        <button
            onClick={onClick}
            className="w-full p-4 rounded-2xl border border-slate-200 hover:border-indigo-300 hover:shadow-lg hover:shadow-indigo-100/50 transition-all bg-white group"
        >
            <div className="flex items-start gap-4">
                {/* Icon */}
                <div className="flex-shrink-0 p-3 bg-gradient-to-br from-slate-50 to-slate-100 rounded-xl group-hover:from-indigo-50 group-hover:to-purple-50 transition-all">
                    {getIcon()}
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0 text-right">
                    {/* Header */}
                    <div className="flex items-start justify-between gap-2 mb-2">
                        <div className="flex-1">
                            <h3 className="font-bold text-slate-900 mb-1 truncate">
                                {getTransactionTitle()}
                            </h3>
                            <p className="text-sm text-slate-500">
                                {formatDate(transaction.created_at)}
                            </p>
                        </div>
                        <IconArrowRight className="w-5 h-5 text-slate-400 group-hover:text-indigo-600 transition-colors flex-shrink-0" />
                    </div>

                    {/* Amount & Status */}
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                        <div className={`text-2xl font-bold ${getAmountColor()}`}>
                            {getAmountPrefix()}{formatAmount(transaction.amount)}
                            <span className="text-sm text-slate-500 mr-1">تومان</span>
                        </div>
                        {getStatusBadge()}
                    </div>

                    {/* Additional Info */}
                    {transaction.gatewayRefId && (
                        <div className="mt-2 pt-2 border-t border-slate-100">
                            <p className="text-xs text-slate-500">
                                کد رهگیری: <span className="font-mono text-slate-700">{transaction.gatewayRefId}</span>
                            </p>
                        </div>
                    )}
                </div>
            </div>
        </button>
    );
}
