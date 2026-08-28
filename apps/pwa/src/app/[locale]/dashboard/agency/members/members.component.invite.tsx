'use client';

import { smsEnabled } from '@/config/features.config';
import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { cn } from '@/libs/style/style.util.helpers';
import { Button, Input, isInternationalPhone, PhoneInput } from '@/ui/atoms';
import { IconUserPlus } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'react-toastify';
import { useInviteMember } from './members.api';

/** Deliberately loose: the API validates properly, this only stops obvious typos. */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Which identity the colleague is invited by. Phone stays the default. */
type Channel = 'phone' | 'email';
/**
 * Email alone where the deployment has no SMS provider: the API refuses an
 * invitation to a number there, because the colleague could never receive a
 * code and an email sign-in would mint a different account.
 */
const CHANNELS: Channel[] = smsEnabled ? ['phone', 'email'] : ['email'];

/**
 * Invite by phone number or email address, because those are what signing in
 * uses. No link, no second signup: the colleague signs in with that identity
 * and the invitation is already theirs.
 *
 * One or the other, never both — the API refuses an invitation naming two
 * identities, since a membership points at one account.
 */
export function InviteMemberForm({ onInvited }: { onInvited: () => void }) {
  const t = useTranslations('dashboard.members.invite');
  const errorMessage = useApiErrorMessage();
  const [channel, setChannel] = useState<Channel>(CHANNELS[0]);
  const [identifier, setIdentifier] = useState('');
  const [error, setError] = useState<string | null>(null);
  const { submit, isLoading } = useInviteMember();

  const switchChannel = (next: Channel) => {
    if (next === channel) return;
    // The field is not shared between the two: an address left in the box
    // would be sent as a phone number on the next submit.
    setChannel(next);
    setIdentifier('');
    setError(null);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    const trimmed = identifier.trim();
    const isValid = channel === 'email'
      ? EMAIL.test(trimmed)
      : isInternationalPhone(trimmed);
    if (!isValid) {
      setError(t(channel === 'email' ? 'invalidEmail' : 'invalidPhone'));
      return;
    }

    try {
      setError(null);
      await submit(
        channel === 'email'
          ? { email: trimmed, role: 'agency_member' }
          : { phone: trimmed, role: 'agency_member' },
      );
      setIdentifier('');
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
      <p className="mt-1 text-sm text-slate-600">
        {t(channel === 'email' ? 'hintEmail' : 'hint')}
      </p>

      {/* Same segmented pair the login panel uses, so "how do I reach this
          person" is asked the same way on both sides of the invitation. It
          disappears with the phone channel, on both sides alike. */}
      {CHANNELS.length > 1 && (
        <fieldset className="mt-4">
          <legend className="sr-only">{t('channelLabel')}</legend>
          <div className="grid max-w-xs grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
            {CHANNELS.map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={channel === option}
                onClick={() => switchChannel(option)}
                disabled={isLoading}
                className={cn(
                  'rounded-lg px-3 py-2 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50',
                  channel === option
                    ? 'bg-primary text-primary-ink shadow-sm'
                    : 'text-slate-600 hover:text-slate-900',
                )}
              >
                {t(`channel.${option}`)}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-start">
        {channel === 'phone' ? (
          <PhoneInput
            key="phone"
            value={identifier}
            onChange={setIdentifier}
            aria-label={t('phoneLabel')}
            containerClassName="sm:flex-1"
            error={error ?? undefined}
            disabled={isLoading}
          />
        ) : (
          <Input
            key="email"
            value={identifier}
            onChange={(event) => setIdentifier(event.target.value)}
            placeholder={t('emailPlaceholder')}
            aria-label={t('emailLabel')}
            dir="ltr"
            className="text-start"
            inputMode="email"
            containerClassName="sm:flex-1"
            error={error ?? undefined}
          />
        )}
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
