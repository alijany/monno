'use client';

import { Button, Input, Modal } from '@/ui/atoms';
import { IconPhone, IconX } from '@tabler/icons-react';
import { useState } from 'react';
import { useTranslations } from 'next-intl';

interface PhoneChangeModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentPhone: string;
  onSubmit: (phoneNumber: string, otp: string) => Promise<void>;
  onSendOtp: (phoneNumber: string) => Promise<void>;
}

export function PhoneChangeModal({
  isOpen,
  onClose,
  currentPhone,
  onSubmit,
  onSendOtp
}: PhoneChangeModalProps) {
  const t = useTranslations('dashboard.profile.phoneModal');
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [otp, setOtp] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSendOtp = async () => {
    setError('');
    if (!/^0\d{9,10}$/.test(phoneNumber)) {
      setError(t('phoneFormat'));
      return;
    }
    setIsLoading(true);
    try {
      await onSendOtp(phoneNumber);
      setStep('otp');
    } catch (err: unknown) {
      setError((err as Error).message || t('sendError'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    setError('');
    setIsLoading(true);
    try {
      await onSubmit(phoneNumber, otp);
      handleClose();
    } catch (err: unknown) {
      setError((err as Error).message || t('verifyError'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleClose = () => {
    setStep('phone');
    setPhoneNumber('');
    setOtp('');
    setError('');
    onClose();
  };

  return (
    <Modal isOpen={isOpen} onClose={handleClose}>
      <div className="bg-white rounded-3xl p-6 lg:p-8 w-full max-w-md mx-auto relative">
        {/* Close button */}
        <button
          type="button"
          aria-label={t('close')}
          onClick={handleClose}
          className="absolute start-4 top-4 p-2 rounded-xl hover:bg-slate-100 transition-colors"
        >
          <IconX className="size-5 text-slate-600" />
        </button>

        {/* Header */}
        <div className="flex flex-col items-center mb-8">
          <div className="p-4 rounded-2xl bg-primary/10 mb-4">
            <IconPhone className="size-8 text-primary-700" />
          </div>
          <h2 className="text-2xl font-bold text-slate-900">{t('title')}</h2>
          <p className="text-slate-600 mt-2 text-center">
            {step === 'phone'
              ? t('phoneStepDescription')
              : t('otpStepDescription')}
          </p>
        </div>

        {/* Current phone display */}
        <div className="mb-6 p-4 rounded-2xl bg-slate-50">
          <div className="text-sm text-slate-600 mb-1">{t('currentPhone')}</div>
          <div dir="ltr" className="font-semibold text-slate-900 font-mono">{currentPhone}</div>
        </div>

        {/* Form */}
        <div className="space-y-4">
          {step === 'phone' ? (
            <>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  {t('newPhone')}
                </label>
                <Input
                  type="tel"
                  inputMode="numeric"
                  dir="ltr"
                  placeholder={t('phonePlaceholder')}
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  className="font-mono"
                />
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-red-50 text-red-600 text-sm">
                  {error}
                </div>
              )}

              <Button
                onClick={handleSendOtp}
                disabled={!phoneNumber || isLoading}
                className="w-full"
                size="lg"
              >
                {isLoading ? t('sending') : t('sendOtp')}
              </Button>
            </>
          ) : (
            <>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  {t('otp')}
                </label>
                <Input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder={t('otpPlaceholder')}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  className="font-mono text-center text-2xl tracking-widest"
                  maxLength={4}
                />
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-red-50 text-red-600 text-sm">
                  {error}
                </div>
              )}

              <div className="flex gap-3">
                <Button
                  variant="outline"
                  type="button"
                  onClick={() => setStep('phone')}
                  className="flex-1"
                >
                  {t('back')}
                </Button>
                <Button
                  type="button"
                  onClick={handleVerifyOtp}
                  disabled={!otp || isLoading}
                  className="flex-1"
                  size="lg"
                >
                  {isLoading ? t('verifying') : t('verify')}
                </Button>
              </div>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}
