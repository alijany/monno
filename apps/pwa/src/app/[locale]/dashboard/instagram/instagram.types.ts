export type InstagramAccountStatus = 'connected' | 'expired' | 'revoked';

export interface InstagramAccount {
  id: number;
  /** String, always — Instagram ids overflow JS numbers. Never parse it. */
  igUserId: string;
  username: string;
  accountType?: string;
  status: InstagramAccountStatus;
  scopes: string[];
  /** Non-empty when the connection predates a scope we now request. */
  missingScopes: string[];
  connectedAt?: string;
  tokenExpiresAt?: string;
  expiresInDays: number | null;
  expiringSoon: boolean;
}

export interface InstagramConnection {
  /** Whether the agency can act on Instagram right now — branch on this, not on `account`. */
  connected: boolean;
  account: InstagramAccount | null;
}

/** Outcome codes the OAuth callback appends to `?result=` when it lands back here. */
export type ConnectResult =
  | 'connected'
  | 'denied'
  | 'invalid_state'
  | 'account_taken'
  | 'exchange_failed';

export const connectResultMessages: Record<
  ConnectResult,
  { tone: 'success' | 'error'; text: string }
> = {
  connected: {
    tone: 'success',
    text: 'حساب اینستاگرام با موفقیت متصل شد.',
  },
  denied: {
    tone: 'error',
    text: 'دسترسی در اینستاگرام تأیید نشد. برای اتصال، باید همهٔ دسترسی‌های درخواستی را بپذیرید.',
  },
  invalid_state: {
    tone: 'error',
    text: 'زمان این درخواست اتصال به پایان رسیده است. دوباره تلاش کنید.',
  },
  account_taken: {
    tone: 'error',
    text: 'این حساب اینستاگرام قبلاً به آژانس دیگری متصل شده است. با پشتیبانی تماس بگیرید.',
  },
  exchange_failed: {
    tone: 'error',
    text: 'اتصال کامل نشد. چند لحظه دیگر دوباره تلاش کنید.',
  },
};
