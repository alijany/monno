'use client';

import { useApiErrorMessage } from '@/libs/api/api.hook.use-error-message';
import { usePathname, useRouter } from '@/i18n/i18n.navigation';
import { cn } from '@/libs/style/style.util.helpers';
import { Button } from '@/ui/atoms';
import { IconArrowLeft, IconUserCheck } from '@tabler/icons-react';
import { useTranslations } from 'next-intl';
import {
  ComponentType,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import LoginPanel, { EmbeddedLogin } from './auth.component.modal';
import { useAuth } from './auth.context.provider';

/**
 * What survives a reload or a Google round trip: the values, and whether the
 * visitor had already asked to submit them when they left to sign in.
 */
interface StoredDraft<T> {
  values: T;
  submitOnSignIn: boolean;
}

function parseDraft<T>(raw: string | null): StoredDraft<T> | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StoredDraft<T>;
  } catch {
    return null;
  }
}

// Nothing else writes the draft while the flow is open.
const subscribeToNothing = () => () => {};

export interface JoinDetailsProps<T> {
  /** The restored draft, for the form's defaults. */
  initialValues?: T;
  signedIn: boolean;
  /** Called with validated values; the flow decides whether to sign in first. */
  onContinue: (values: T) => void;
}

interface JoinFlowProps<T> {
  /** Session-storage key for the draft. */
  draftKey: string;
  loginIntent: EmbeddedLogin['intent'];
  /**
   * The account already holds what this flow creates — before it started, or
   * because it was just submitted. Undefined while that is still being read.
   */
  done: boolean | undefined;
  doneHref: string;
  /** Sends the request for the signed-in account. Throws to report a refusal. */
  submit: (values: T) => Promise<void>;
  Details: ComponentType<JoinDetailsProps<T>>;
}

/**
 * A public application with sign-in as its last step
 * (docs/engine/e7-public-site.md §Sign-in and landing).
 *
 * The visitor fills in the request first; only then, and only if they are not
 * signed in, does the account step appear. A signed-in visitor just submits.
 * Either way the account ends up holding exactly what it asked for, so the
 * panel it lands in is one it actually has.
 */
export function JoinFlow<T>({
  draftKey,
  loginIntent,
  done,
  doneHref,
  submit,
  Details,
}: JoinFlowProps<T>) {
  const t = useTranslations('join');
  const errorMessage = useApiErrorMessage();
  const router = useRouter();
  const pathname = usePathname();
  const { isAuthenticated, isLoading: isAuthLoading, user } = useAuth();

  // Session storage exists only in the browser: the server snapshot is
  // `undefined`, which keeps the flow on its placeholder until hydration.
  const storedDraft = useSyncExternalStore(
    subscribeToNothing,
    () => sessionStorage.getItem(draftKey),
    () => undefined,
  );
  const [localDraft, setLocalDraft] = useState<StoredDraft<T> | null>(null);
  const restoredDraft = useMemo(
    () => (storedDraft ? parseDraft<T>(storedDraft) : null),
    [storedDraft],
  );
  const draft = localDraft ?? restoredDraft;

  const [step, setStep] = useState<'details' | 'account'>('details');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Remounts the details form after a refusal so it reopens on the draft.
  const [attempt, setAttempt] = useState(0);
  const submitStarted = useRef(false);

  // Only the first auth check gates the flow. `isLoading` also covers sending
  // and verifying a code, and gating on it would unmount the sign-in step
  // halfway through.
  const [authReady, setAuthReady] = useState(false);
  if (!authReady && !isAuthLoading) setAuthReady(true);

  const keepDraft = useCallback(
    (next: StoredDraft<T>) => {
      sessionStorage.setItem(draftKey, JSON.stringify(next));
      setLocalDraft(next);
    },
    [draftKey],
  );

  useEffect(() => {
    if (!done) return;
    sessionStorage.removeItem(draftKey);
    router.replace(doneHref);
  }, [done, draftKey, doneHref, router]);

  const send = useCallback(
    async (values: T) => {
      if (submitStarted.current) return;
      submitStarted.current = true;
      setSubmitting(true);
      setError(null);
      keepDraft({ values, submitOnSignIn: false });
      try {
        // Success is reported by `done` turning true, which also navigates.
        await submit(values);
      } catch (submitError) {
        setError(errorMessage(submitError, t('submitError')));
        setStep('details');
        setAttempt((current) => current + 1);
        setSubmitting(false);
        submitStarted.current = false;
      }
    },
    [keepDraft, submit, errorMessage, t],
  );

  // Signed in with a request the visitor had already submitted: after the
  // code step, or back from Google.
  useEffect(() => {
    if (isAuthenticated && done === false && draft?.submitOnSignIn) {
      void send(draft.values);
    }
  }, [isAuthenticated, done, draft, send]);

  const handleContinue = (values: T) => {
    if (isAuthenticated) {
      void send(values);
      return;
    }
    keepDraft({ values, submitOnSignIn: true });
    setError(null);
    setStep('account');
  };

  if (
    storedDraft === undefined ||
    !authReady ||
    done ||
    (isAuthenticated && done === undefined)
  ) {
    return <FlowPlaceholder />;
  }

  if (submitting) {
    return (
      <div
        role="status"
        className="flex min-h-48 items-center justify-center rounded-2xl border border-line bg-white p-6 text-sm text-slate-600"
      >
        {t('submitting')}
      </div>
    );
  }

  const steps = [t('steps.details'), t('steps.account')];
  const current = step === 'details' ? 0 : 1;

  return (
    <div className="flex flex-col gap-5">
      {isAuthenticated ? (
        <p className="flex items-center gap-2 rounded-xl bg-surface-soft px-4 py-3 text-sm text-slate-700">
          <IconUserCheck className="size-5 shrink-0 text-primary-700" aria-hidden />
          <span>
            {t.rich('signedInAs', {
              account: () => (
                <bdi dir="ltr" className="font-semibold text-slate-900">
                  {user?.phone ?? user?.email}
                </bdi>
              ),
            })}
          </span>
        </p>
      ) : (
        <ol className="flex flex-wrap items-center gap-2 text-sm" aria-label={t('steps.label')}>
          {steps.map((label, index) => (
            <li
              key={label}
              aria-current={index === current ? 'step' : undefined}
              className={cn(
                'flex items-center gap-2',
                index === current ? 'font-semibold text-brand-ink' : 'text-slate-500',
              )}
            >
              <span
                className={cn(
                  'flex size-6 items-center justify-center rounded-full text-xs font-bold',
                  index === current
                    ? 'bg-primary text-primary-ink'
                    : 'bg-slate-100 text-slate-600',
                )}
              >
                {t('steps.number', { number: index + 1 })}
              </span>
              {label}
              {index < steps.length - 1 && (
                <span aria-hidden className="mx-1 h-px w-6 bg-line" />
              )}
            </li>
          ))}
        </ol>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-red-100 bg-red-50 px-3.5 py-3 text-sm leading-6 text-red-700"
        >
          {error}
        </p>
      )}

      {step === 'details' ? (
        <Details
          key={attempt}
          initialValues={draft?.values}
          signedIn={isAuthenticated}
          onContinue={handleContinue}
        />
      ) : (
        <div className="flex flex-col gap-4">
          <div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setStep('details')}
              className="gap-1.5"
            >
              <IconArrowLeft className="size-4 rtl:rotate-180" aria-hidden />
              {t('back')}
            </Button>
          </div>
          {/* Submission after sign-in is the effect above: it reads the
              stored draft, so a Google round trip ends the same way. */}
          <LoginPanel
            embedded={{
              intent: loginIntent,
              returnTo: `${pathname}${window.location.search}`,
            }}
          />
        </div>
      )}
    </div>
  );
}

function FlowPlaceholder() {
  return (
    <div
      className="min-h-96 w-full animate-pulse rounded-2xl border border-line bg-white motion-reduce:animate-none"
      aria-hidden
    />
  );
}
