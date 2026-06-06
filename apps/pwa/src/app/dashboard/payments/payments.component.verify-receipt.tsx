'use client';

import { Button } from '@/ui/atoms';
import { IconAlertCircle, IconCheck, IconX, IconEye } from '@tabler/icons-react';
import { useState } from 'react';
import { useVerifyPaymentReceipt } from './payments.api';
import { VerifyPaymentReceiptDto, PaymentReceiptStatus, PaymentMethod } from './payments.types';

interface VerifyPaymentReceiptModalProps {
    receiptId: number;
    clientReferenceId: number;
    method: PaymentMethod;
    action: PaymentReceiptStatus.APPROVED | PaymentReceiptStatus.REJECTED | PaymentReceiptStatus.REQUIRES_REVIEW;
    currentAmount?: number;
    receiptFileUrl?: string;
    onClose: () => void;
    onSuccess: () => void;
}

export function VerifyPaymentReceiptModal({
    receiptId,
    clientReferenceId,
    action,
    currentAmount,
    method,
    receiptFileUrl,
    onClose,
    onSuccess,
}: VerifyPaymentReceiptModalProps) {
    const [rejectionReason, setRejectionReason] = useState('');
    const [verifiedAmount, setVerifiedAmount] = useState(currentAmount || 0);
    const [notes, setNotes] = useState('');
    const { submit, error, isLoading } = useVerifyPaymentReceipt();

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        const data: VerifyPaymentReceiptDto = {
            receiptId,
            clientReferenceId,
            status: action,
            method,
            rejectionReason: action === PaymentReceiptStatus.REJECTED ? rejectionReason.trim() || undefined : undefined,
            verifiedAmount: action === PaymentReceiptStatus.APPROVED ? verifiedAmount : undefined,
            notes: notes.trim() || undefined
        };

        try {
            await submit(data);
            onSuccess();
        } catch (error) {
            console.error(error);
        }
    };

    const getActionConfig = () => {
        switch (action) {
            case PaymentReceiptStatus.APPROVED:
                return {
                    title: 'تایید فیش پرداخت',
                    icon: <IconCheck size={24} className="text-green-500" />,
                    color: 'green',
                    message: 'این فیش پرداخت تایید خواهد شد. آیا مطمئن هستید؟'
                };
            case PaymentReceiptStatus.REJECTED:
                return {
                    title: 'رد فیش پرداخت',
                    icon: <IconX size={24} className="text-red-500" />,
                    color: 'red',
                    message: 'این فیش پرداخت رد خواهد شد. آیا مطمئن هستید؟'
                };
            case PaymentReceiptStatus.REQUIRES_REVIEW:
                return {
                    title: 'نیاز به بررسی مجدد',
                    icon: <IconEye size={24} className="text-yellow-500" />,
                    color: 'yellow',
                    message: 'این فیش پرداخت برای بررسی مجدد علامت‌گذاری خواهد شد.'
                };
        }
    };

    const config = getActionConfig();

    return (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={onClose}>
            <div className="bg-white p-5 rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
                <h3 className="text-xl font-bold mb-4 flex items-center gap-2">
                    {config.icon}
                    {config.title}
                </h3>

                {receiptFileUrl && (
                    <div className="mb-4 p-3 bg-gray-50 rounded-lg">
                        <p className="text-sm text-gray-600 mb-2">فیش پرداخت:</p>
                        <a
                            href={receiptFileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-blue-600 hover:text-blue-800 text-sm flex items-center gap-2"
                        >
                            <IconEye size={16} />
                            مشاهده فیش پرداخت
                        </a>
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className={`p-3 rounded-lg flex items-center gap-2 ${config.color === 'green' ? 'bg-green-50 text-green-700' :
                        config.color === 'red' ? 'bg-red-50 text-red-700' :
                            'bg-yellow-50 text-yellow-700'
                        }`}>
                        <IconAlertCircle size={20} />
                        <div>{config.message}</div>
                    </div>

                    {action === PaymentReceiptStatus.APPROVED && (
                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">
                                مبلغ تایید شده (تومان) <span className="text-red-500">*</span>
                            </label>
                            <input
                                type="number"
                                value={verifiedAmount}
                                onChange={(e) => setVerifiedAmount(Number(e.target.value))}
                                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-500"
                                placeholder="مبلغ تایید شده را وارد کنید"
                                min={1000}
                                required
                            />
                        </div>
                    )}

                    {action === PaymentReceiptStatus.REJECTED && (
                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">
                                دلیل رد <span className="text-red-500">*</span>
                            </label>
                            <textarea
                                value={rejectionReason}
                                onChange={(e) => setRejectionReason(e.target.value)}
                                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-500"
                                rows={3}
                                placeholder="دلیل رد فیش پرداخت را وارد کنید"
                                required
                            />
                        </div>
                    )}

                    <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">یادداشت (اختیاری)</label>
                        <textarea
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-500"
                            rows={3}
                            placeholder="یادداشت خود را وارد کنید"
                        />
                    </div>

                    {error && (
                        <div className="p-2 bg-red-50 text-red-500 rounded-lg text-sm">
                            {error.message || 'خطا در بروزرسانی فیش پرداخت'}
                        </div>
                    )}

                    <div className="flex justify-end gap-2 mt-6">
                        <Button type="button" variant="outline" onClick={onClose} disabled={isLoading}>
                            انصراف
                        </Button>
                        <Button
                            type="submit"
                            variant={config.color === 'green' ? 'secondary' : 'primary'}
                            disabled={isLoading}
                        >
                            {config.color === 'green' ? 'تایید فیش' :
                                config.color === 'red' ? 'رد فیش' :
                                    'نیاز به بررسی'}
                        </Button>
                    </div>
                </form>
            </div>
        </div>
    );
}
