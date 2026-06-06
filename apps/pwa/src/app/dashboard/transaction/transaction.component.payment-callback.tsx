'use client';

import { Button } from '@/ui/atoms';
import {
  IconAlertTriangle,
  IconCheck,
  IconCrown,
  IconWallet,
  IconX,
} from '@tabler/icons-react';
import { IconHome } from '@tabler/icons-react';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

const SESSION_KEY_SUBSCRIPTION_TIER = 'pending_subscription_tier';
const SESSION_KEY_TOPUP_RETURN = 'topup_return_to';

interface PaymentCallbackComponentProps {
  transactionId: string;
}

export function PaymentCallbackComponent({ transactionId }: PaymentCallbackComponentProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const status = searchParams.get('status');
  const code = searchParams.get('code');
  const reason = searchParams.get('reason');

  const [paymentType, setPaymentType] = useState<'subscription' | 'topup' | null>(null);
  const [pendingTier, setPendingTier] = useState<string | null>(null);

  useEffect(() => {
    const tier = sessionStorage.getItem(SESSION_KEY_SUBSCRIPTION_TIER);
    const topupReturn = sessionStorage.getItem(SESSION_KEY_TOPUP_RETURN);

    if (tier) {
      setPaymentType('subscription');
      setPendingTier(tier);
      if (status === 'success') {
        sessionStorage.removeItem(SESSION_KEY_SUBSCRIPTION_TIER);
      }
    } else if (topupReturn) {
      setPaymentType('topup');
      if (status === 'success') {
        sessionStorage.removeItem(SESSION_KEY_TOPUP_RETURN);
      }
    } else {
      setPaymentType(null);
    }
  }, [status]);

  let message = '';
  if (status === 'failure') {
    if (reason === 'verification_failed') {
      message = 'تایید پرداخت با خطا مواجه شد.';
    } else if (reason === 'gateway_declined') {
      message = 'پرداخت توسط درگاه رد شد یا لغو گردید. لطفا دوباره تلاش کنید.';
    } else {
      message = 'پرداخت ناموفق بود. لطفا دوباره تلاش کنید.';
    }
  } else if (status === 'error') {
    if (code === 'TXN_NOT_FOUND') {
      message = 'تراکنش مورد نظر یافت نشد.';
    } else if (code === 'MISSING_PARAMS') {
      message = 'اطلاعات مورد نیاز از درگاه دریافت نشد.';
    } else {
      message = 'خطایی در پردازش پرداخت رخ داده است.';
    }
  } else if (status !== 'success') {
    message = 'وضعیت پرداخت نامشخص است.';
  }

  const getSuccessContent = () => {
    if (paymentType === 'subscription') {
      return {
        icon: <IconCrown className="size-10 text-purple-600" />,
        iconBg: 'bg-purple-100',
        title: 'اشتراک شما فعال شد',
        subtitle: `پلن ${pendingTier === 'pro' ? 'حرفه‌ای' : pendingTier === 'enterprise' ? 'سازمانی' : 'جدید'} با موفقیت فعال گردید`,
        primaryAction: () => router.push('/dashboard'),
        primaryLabel: 'رفتن به داشبورد',
        secondaryAction: () => router.push('/dashboard/subscription'),
        secondaryLabel: 'مشاهده پلن',
      };
    } else if (paymentType === 'topup') {
      return {
        icon: <IconWallet className="size-10 text-emerald-600" />,
        iconBg: 'bg-emerald-100',
        title: 'کیف پول شارژ شد',
        subtitle: 'موجودی کیف پول شما با موفقیت افزایش یافت',
        primaryAction: () => router.push('/dashboard/wallet'),
        primaryLabel: 'مشاهده کیف پول',
        secondaryAction: () => router.push('/dashboard/subscription'),
        secondaryLabel: 'خرید اشتراک',
      };
    } else {
      return {
        icon: <IconCheck className="size-10 text-green-600" />,
        iconBg: 'bg-green-100',
        title: 'پرداخت موفق',
        subtitle: 'پرداخت شما با موفقیت انجام شد',
        primaryAction: () => router.push('/dashboard'),
        primaryLabel: 'رفتن به داشبورد',
        secondaryAction: () => router.push('/'),
        secondaryLabel: 'بازگشت به خانه',
      };
    }
  };

  const successContent = getSuccessContent();

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4" dir="rtl">
      <img alt='grid' src="/images/Grid2.svg" className='absolute top-0 left-0 h-screen w-screen object-cover' />
      <div className="bg-white rounded-2xl shadow-xl shadow-black/5 p-1 max-w-96 w-full relative">
        {status === 'success' ? (
          <div className="p-6">
            <div className="flex flex-col items-center text-center py-6">
              <div className={`w-20 h-20 rounded-full ${successContent.iconBg} flex items-center justify-center mb-4 shadow-lg`}>
                {successContent.icon}
              </div>
              <h2 className="text-2xl font-bold text-slate-800 mb-2">
                {successContent.title}
              </h2>
              <p className="text-slate-500 text-sm">
                {successContent.subtitle}
              </p>
            </div>

            <div className='flex rounded-2xl border-neutral-100 border p-3 justify-between items-center mb-6'>
              <div className='flex items-center gap-2'>
                <div className='size-8 flex justify-center items-center bg-green-600/20 rounded-full'>
                  <IconCheck className="size-5 text-green-600" />
                </div>
                <div>
                  <div className='text-base font-semibold'>پرداخت موفق</div>
                  <div className='text-xs mt-1 text-neutral-500'>شماره تراکنش {transactionId}</div>
                </div>
              </div>
              <Button variant='secondary' size='sm' className='text-xs'>
                دریافت رسید
              </Button>
            </div>

            <div className="space-y-3">
              <Button
                onClick={successContent.primaryAction}
                className="w-full bg-gradient-to-r from-indigo-600 to-purple-600 text-white py-3"
              >
                {successContent.primaryLabel}
              </Button>
              <Button
                onClick={successContent.secondaryAction}
                variant="secondary"
                className="w-full py-3"
              >
                {successContent.secondaryLabel}
              </Button>
            </div>
          </div>
        ) : (
          <div>
            <div className='flex flex-col items-center justify-center px-6 pt-10 pb-6'>
              <div className='size-16 flex items-center justify-center rounded-full bg-red-100'>
                <IconX className="h-10 w-10 text-red-600" />
              </div>
              <div className='mt-4 text-xl font-bold text-slate-800'>پرداخت ناموفق</div>
              <div className='mt-2 text-sm text-center text-slate-500'>
                {message}
              </div>
            </div>

            <div className='flex rounded-2xl mx-6 mt-4 border-neutral-100 border p-2.5 justify-between items-center'>
              <div className='flex items-center gap-2'>
                <div className='size-8 flex justify-center items-center bg-red-100 rounded-full'>
                  <IconAlertTriangle className="size-5 text-red-600" />
                </div>
                <div>
                  <div className='text-lg font-semibold'>پرداخت ناموفق</div>
                  <div className='text-xs mt-1.5 text-neutral-500'>شماره تراکنش {transactionId}</div>
                </div>
              </div>
              <Button size='sm' className="text-sm">
                تلاش مجدد
              </Button>
            </div>

            <div className="space-y-3 mt-10 mx-6 mb-6">
              <Link href='/' className='w-full'>
                <Button variant='secondary' className="w-full text-sm flex items-center gap-2 mt-2">
                  <IconHome className="h-4 w-4" />
                  بازگشت به صفحه اصلی
                </Button>
              </Link>
            </div>

            <div className="mx-6 mb-6 p-4 bg-yellow-50 rounded-lg border border-yellow-200">
              <div className="flex items-start gap-3">
                <IconAlertTriangle className="h-5 w-5 text-yellow-600 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="text-yellow-800 text-sm font-medium mb-1">نیاز به کمک دارید؟</p>
                  <p className="text-yellow-700 text-sm">
                    در صورت تکرار مشکل، با پشتیبانی تماس بگیرید و شماره تراکنش را ارائه دهید.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
