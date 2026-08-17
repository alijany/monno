'use client';

import { Button, Input } from '@/ui/atoms';
import { Modal } from '@/ui/atoms/ui.modal';
import { IconX } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { useStartLogin, useVerifyOtp } from './crawler.api';
import { AuthStatusPill } from './crawler.component.status-pill';
import { CrawlTarget, CrawlerAuthStatus } from './crawler.types';

interface OtpLoginModalProps {
  target: CrawlTarget;
  authStatus: CrawlerAuthStatus;
  isOpen: boolean;
  onClose: () => void;
  onChanged?: () => void;
}

/**
 * Drives the interactive OTP login from the dashboard:
 *   enter phone -> "start" (target sends OTP) -> enter code -> "verify".
 * Backed by the backend state machine (see `CrawlerAuthProvider`).
 */
export function OtpLoginModal({
  target,
  authStatus,
  isOpen,
  onClose,
  onChanged,
}: OtpLoginModalProps) {
  const t = useTranslations('dashboard.crawler.login');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [hint, setHint] = useState<string | undefined>();

  const startLogin = useStartLogin(target.id);
  const verifyOtp = useVerifyOtp(target.id);

  // Show the OTP step as soon as the backend reports OTP_PENDING.
  const step = authStatus === CrawlerAuthStatus.OTP_PENDING ? 'otp' : 'phone';

  useEffect(() => {
    if (isOpen) {
      setOtp('');
      setHint(undefined);
    }
  }, [isOpen]);

  const handleStart = async (e: React.FormEvent) => {
    e.preventDefault();
    setHint(undefined);
    try {
      await startLogin.submit({ phone });
      setHint(t('codeSent'));
      onChanged?.();
    } catch {
      setHint(t('errors.start'));
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setHint(undefined);
    try {
      const result = await verifyOtp.submit({ otp });
      if (result.authStatus === CrawlerAuthStatus.LOGGED_IN) {
        onChanged?.();
        onClose();
      } else {
        setHint(t('errors.invalidCode'));
      }
    } catch {
      setHint(t('errors.verify'));
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      className="bg-white lg:min-w-[460px]"
    >
      <div className="flex flex-col gap-4 p-6">
        <div className="flex items-start justify-between gap-3">
          <h2 className="min-w-0 text-lg font-bold text-slate-800">
            {t('title', { name: target.name })}
          </h2>
          <div className="flex shrink-0 items-center gap-2">
            <AuthStatusPill status={authStatus} />
            <Button variant="outline" className="!px-2" onClick={onClose}>
              <IconX className="size-5" />
            </Button>
          </div>
        </div>

        {step === 'phone' ? (
          <form onSubmit={handleStart} className="space-y-4">
            <Input
              id="crawler-login-phone"
              label={t('phoneLabel')}
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="0912-345-6789"
              dir="ltr"
              className="ltr:text-left"
              required
            />
            <Button
              type="submit"
              className="min-h-11 w-full"
              disabled={startLogin.isLoading || !phone}
            >
              {startLogin.isLoading ? t('sending') : t('sendCode')}
            </Button>
          </form>
        ) : (
          <form onSubmit={handleVerify} className="space-y-4">
            <Input
              id="crawler-login-otp"
              label={t('otpLabel')}
              value={otp}
              onChange={(e) => setOtp(e.target.value)}
              placeholder="----"
              dir="ltr"
              className="ltr:text-left"
              required
            />
            <Button
              type="submit"
              className="min-h-11 w-full"
              disabled={verifyOtp.isLoading || !otp}
            >
              {verifyOtp.isLoading ? t('verifying') : t('verify')}
            </Button>
          </form>
        )}

        {hint && <p className="text-[12px] text-slate-500">{hint}</p>}
      </div>
    </Modal>
  );
}
