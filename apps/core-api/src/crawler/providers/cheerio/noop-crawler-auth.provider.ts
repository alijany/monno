import { CrawlerAuthStatus } from '../../crawler.constants';
import {
  AuthChallenge,
  AuthResult,
  AuthSessionData,
  CrawlerAuthProvider,
  StartLoginInput,
  SubmitOtpInput,
} from '../crawler-auth.interface';

/**
 * Trivial {@link CrawlerAuthProvider} for public, no-login targets
 * (`requiresAuth: false`). `checkSession` always reports logged-in since
 * there is nothing to re-validate; `startLogin`/`submitOtp` throw so a public
 * target accidentally wired into the dashboard's OTP login UI fails loudly
 * instead of silently doing nothing.
 */
export class NoopCrawlerAuthProvider implements CrawlerAuthProvider {
  async startLogin(input: StartLoginInput): Promise<AuthChallenge> {
    void input;
    throw new Error(
      'This target requires no authentication; login is not supported.',
    );
  }

  async submitOtp(input: SubmitOtpInput): Promise<AuthResult> {
    void input;
    throw new Error(
      'This target requires no authentication; login is not supported.',
    );
  }

  async checkSession(session: AuthSessionData): Promise<CrawlerAuthStatus> {
    void session;
    return CrawlerAuthStatus.LOGGED_IN;
  }

  async logout(session: AuthSessionData): Promise<void> {
    void session;
  }
}
