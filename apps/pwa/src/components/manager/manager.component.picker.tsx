'use client';

import { smsEnabled } from '@/config/features.config';
import { cn } from '@/libs/style/style.util.helpers';
import {
  Button,
  Input,
  isInternationalPhone,
  normalizePhoneDigits,
  PhoneInput,
} from '@/ui/atoms';
import { DataView } from '@/ui/molecules';
import { IconSearch, IconUserCheck } from '@tabler/icons-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { useManagerCandidates } from './manager.api';
import { ManagerCandidate, ManagerPayload } from './manager.types';

type Mode = 'existing' | 'new';
type Identity = 'phone' | 'email';

const EMPTY_PERSON = { phone: '', email: '', firstName: '', lastName: '' };

/** Loose on purpose: the API's `IsEmail` is the real check. */
export const looksLikeEmail = (value: string) => /^\S+@\S+\.\S+$/.test(value.trim());

/**
 * The "who will manage this?" part of a staff create form: pick an existing
 * account, or enter a new person by phone or email. Returns the fields to
 * render and a `validate` that marks what is missing and, when nothing is,
 * hands back the payload for the owning domain's create route.
 */
export function useManagerInput({ disabled }: { disabled?: boolean } = {}) {
  const t = useTranslations('dashboard.manager');
  const [mode, setMode] = useState<Mode>('existing');
  const [selected, setSelected] = useState<ManagerCandidate | null>(null);
  const [identity, setIdentity] = useState<Identity>(
    smsEnabled ? 'phone' : 'email',
  );
  const [person, setPerson] = useState(EMPTY_PERSON);
  const [error, setError] = useState<string>();

  const validate = (): ManagerPayload | null => {
    if (mode === 'existing') {
      if (!selected) {
        setError(t('validation.required'));
        return null;
      }
      return { userId: selected.id };
    }

    if (identity === 'phone' && !isInternationalPhone(person.phone)) {
      setError(t('validation.phone'));
      return null;
    }
    if (identity === 'email' && !looksLikeEmail(person.email)) {
      setError(t('validation.email'));
      return null;
    }
    return {
      ...(identity === 'phone'
        ? { phone: person.phone }
        : { email: person.email.trim().toLowerCase() }),
      firstName: person.firstName.trim() || undefined,
      lastName: person.lastName.trim() || undefined,
    };
  };

  const fields = (
    <fieldset className="space-y-3 rounded-2xl border border-line p-4">
      <legend className="px-1 text-sm font-semibold text-slate-800">
        {t('title')}
      </legend>

      <div
        role="radiogroup"
        aria-label={t('title')}
        className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1"
      >
        {(['existing', 'new'] as const).map((option) => (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={mode === option}
            onClick={() => {
              setMode(option);
              setError(undefined);
            }}
            className={cn(
              'min-h-9 rounded-lg px-3 text-[13px] font-medium transition-colors',
              mode === option
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900',
            )}
          >
            {t(`modes.${option}`)}
          </button>
        ))}
      </div>

      {mode === 'existing' ? (
        <ManagerSearch
          selected={selected}
          onSelect={(candidate) => {
            setSelected(candidate);
            setError(undefined);
          }}
          error={error}
        />
      ) : (
        <div className="space-y-3">
          <div className="flex gap-4 text-sm" role="radiogroup">
            {(['phone', 'email'] as const).map((option) => (
              <label key={option} className="flex items-center gap-2">
                <input
                  type="radio"
                  name="manager-identity"
                  value={option}
                  checked={identity === option}
                  onChange={() => {
                    setIdentity(option);
                    setError(undefined);
                  }}
                />
                {t(`identity.${option}`)}
              </label>
            ))}
          </div>
          {identity === 'phone' ? (
            <PhoneInput
              id="manager-phone"
              label={t('phoneLabel')}
              value={person.phone}
              onChange={(value) => {
                setPerson((current) => ({ ...current, phone: value }));
                setError(undefined);
              }}
              error={error}
              disabled={disabled}
            />
          ) : (
            <Input
              id="manager-email"
              packageId="manager-email"
              type="email"
              dir="ltr"
              label={t('emailLabel')}
              value={person.email}
              onChange={(event) => {
                setPerson((current) => ({ ...current, email: event.target.value }));
                setError(undefined);
              }}
              error={error}
              disabled={disabled}
            />
          )}
          {identity === 'phone' && !smsEnabled && (
            <p className="text-[12px] leading-5 text-amber-700">
              {t('smsDisabledHint')}
            </p>
          )}
          <NameFields
            firstName={person.firstName}
            lastName={person.lastName}
            onChange={(names) => setPerson((current) => ({ ...current, ...names }))}
            disabled={disabled}
          />
          <p className="text-[12px] leading-5 text-slate-500">{t('newHint')}</p>
        </div>
      )}
    </fieldset>
  );

  return { fields, validate };
}

export function NameFields({
  firstName,
  lastName,
  onChange,
  disabled,
}: {
  firstName: string;
  lastName: string;
  onChange: (names: { firstName?: string; lastName?: string }) => void;
  disabled?: boolean;
}) {
  const t = useTranslations('dashboard.manager');
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Input
        id="manager-first-name"
        packageId="manager-first-name"
        label={t('firstName')}
        value={firstName}
        onChange={(event) => onChange({ firstName: event.target.value })}
        maxLength={100}
        disabled={disabled}
      />
      <Input
        id="manager-last-name"
        packageId="manager-last-name"
        label={t('lastName')}
        value={lastName}
        onChange={(event) => onChange({ lastName: event.target.value })}
        maxLength={100}
        disabled={disabled}
      />
    </div>
  );
}

/**
 * Search accounts by name, phone or email and pick one. The query is debounced
 * so typing a phone number is one request, not eleven.
 */
function ManagerSearch({
  selected,
  onSelect,
  error,
}: {
  selected: ManagerCandidate | null;
  onSelect: (candidate: ManagerCandidate | null) => void;
  error?: string;
}) {
  const t = useTranslations('dashboard.manager');
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const { data, error: loadError, isLoading, refresh } =
    useManagerCandidates(debounced);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(toSearchTerm(query)), 300);
    return () => clearTimeout(timer);
  }, [query]);

  if (selected) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-xl border border-primary bg-primary-50 px-3 py-2.5">
        <CandidateSummary candidate={selected} />
        <Button type="button" variant="ghost" size="sm" onClick={() => onSelect(null)}>
          {t('change')}
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <Input
        icon={<IconSearch className="size-4" />}
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={t('searchPlaceholder')}
        aria-label={t('searchLabel')}
        error={error}
      />
      {debounced ? (
        <DataView
          variant="inline"
          data={data}
          error={loadError}
          isLoading={isLoading}
          isEmpty={(loaded) => !loaded.items.length}
          emptyMessage={t('noResults', { query: debounced })}
          onRetry={refresh}
        >
          <ul className="max-h-56 divide-y divide-line overflow-y-auto rounded-xl border border-line">
            {data?.items.map((candidate) => (
              <li key={candidate.id}>
                <button
                  type="button"
                  onClick={() => onSelect(candidate)}
                  className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-start transition-colors hover:bg-canvas"
                >
                  <CandidateSummary candidate={candidate} />
                  <IconUserCheck aria-hidden className="size-4 shrink-0 text-slate-400" />
                </button>
              </li>
            ))}
          </ul>
        </DataView>
      ) : (
        <p className="text-[12px] leading-5 text-slate-500">{t('searchHint')}</p>
      )}
    </div>
  );
}

/**
 * Phones are stored international (`+98935…`), but staff type them the local
 * way — `0935…`, often in Persian digits. Latin digits and no trunk zero make
 * both forms match the stored number's national part.
 */
function toSearchTerm(query: string) {
  const term = normalizePhoneDigits(query.trim());
  return /^0\d{3,}$/.test(term) ? term.slice(1) : term;
}

function CandidateSummary({ candidate }: { candidate: ManagerCandidate }) {
  const t = useTranslations('dashboard.manager');
  const format = useFormatter();
  const contact = candidate.phone ?? candidate.email;
  const agencies = candidate.agencyMemberships.map(
    (membership) => membership.agencyName,
  );

  return (
    <div className="min-w-0">
      <p className="truncate text-sm font-medium text-slate-800">
        {candidate.name ?? <span dir="ltr">{contact}</span>}
      </p>
      {candidate.name && contact && (
        <p className="truncate text-[12px] text-slate-500" dir="ltr">
          {contact}
        </p>
      )}
      {agencies.length > 0 && (
        <p className="truncate text-[12px] text-amber-700">
          {t('alreadyMember', { agencies: format.list(agencies) })}
        </p>
      )}
    </div>
  );
}
