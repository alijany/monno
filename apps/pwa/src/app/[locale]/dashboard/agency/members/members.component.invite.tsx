'use client';

import { Button, Input } from '@/ui/atoms';
import { IconUserPlus } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'react-toastify';
import { useInviteMember } from './members.api';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';

/** Iranian mobile, the only thing an account here can be reached by. */
const MOBILE = /^09\d{9}$/;

/**
 * Invite by phone number, because that is what logging in uses. No link, no
 * second signup: the colleague signs in with this number and the invitation is
 * already theirs.
 */
export function InviteMemberForm({ onInvited }: { onInvited: () => void }) {
  const t = useTranslations('dashboard.members.invite');
  const errorMessage = useApiErrorMessage();
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const { submit, isLoading } = useInviteMember();

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    const trimmed = phone.trim();
    if (!MOBILE.test(trimmed)) {
      setError(t('invalidPhone'));
      return;
    }

    try {
      setError(null);
      await submit({ phone: trimmed, role: 'agency_member' });
      setPhone('');
      onInvited();
      toast.success(t('sent'));
    } catch (err) {
      // The API's message is the specific one — already a member, invitation
      // already open, agency full. Repeating it beats a generic failure.
      setError(errorMessage(err, t('failed')));
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-3xl border border-slate-200/70 bg-white p-5 lg:p-6"
    >
      <h2 className="flex items-center gap-2 font-bold text-slate-900">
        <IconUserPlus className="size-5 text-slate-400" />
        {t('title')}
      </h2>
      <p className="mt-1 text-sm text-slate-600">{t('hint')}</p>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-start">
        <Input
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          placeholder={t('phonePlaceholder')}
          aria-label={t('phoneLabel')}
          dir="ltr"
          inputMode="tel"
          containerClassName="sm:flex-1"
          error={error ?? undefined}
        />
        {/* The label sets the width — a fixed one wraps "Send invitation" onto
            two lines, and each locale needs a different number anyway. */}
        <Button
          type="submit"
          disabled={isLoading}
          className="whitespace-nowrap py-2.5 sm:w-auto"
        >
          {isLoading ? t('sending') : t('submit')}
        </Button>
      </div>
    </form>
  );
}
