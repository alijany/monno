import { EntityRepository } from '@mikro-orm/core';
import { InjectRepository } from '@mikro-orm/nestjs/mikro-orm.common';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { BaseRepositoryService } from 'src/libs/orm/orm.repository.service.base';
import { BROWSER_GATEWAY, CrawlerAuthStatus } from '../crawler.constants';
import { BrowserGateway } from '../browser/browser-gateway.interface';
import { CrawlerProviderRegistry } from '../providers/crawler-provider.registry';
import { CrawlTargetService } from '../targets/crawl-target.service';
import { CrawlSessionEntity } from './crawl-session.entity';
import { CodedBadRequestException } from 'src/libs/error/error.exception.coded';

/**
 * Drives the interactive OTP state machine for a target:
 *   LOGIN_REQUIRED --start--> OTP_PENDING --verify--> LOGGED_IN  (errors -> ERROR)
 *
 * The actual auth work is delegated to the target provider's
 * {@link CrawlerAuthProvider}; this service only persists state transitions.
 */
@Injectable()
export class CrawlSessionService extends BaseRepositoryService<CrawlSessionEntity> {
  private readonly logger = new Logger(CrawlSessionService.name);

  constructor(
    @InjectRepository(CrawlSessionEntity)
    protected repository: EntityRepository<CrawlSessionEntity>,
    private readonly targetService: CrawlTargetService,
    private readonly registry: CrawlerProviderRegistry,
    @Inject(BROWSER_GATEWAY) private readonly browser: BrowserGateway,
  ) {
    super(repository);
  }

  /** Get (or lazily create) the session row for a target. */
  async getOrCreate(targetId: number): Promise<CrawlSessionEntity> {
    const existing = await this.findOne(
      { target: targetId },
      { populate: ['target'] as never },
    );
    if (existing) return existing;

    const target = await this.targetService.getByIdOrThrow(targetId);
    return this.create({ target });
  }

  /**
   * Persist refreshed session material for a target (the `saveSession` port
   * handed to providers via {@link CrawlContext}). Used for non-interactive
   * sessions (e.g. a provider's own warm-up flow), where "logged in" means
   * "warm & un-blocked". Defaults the status to LOGGED_IN so a warmed session
   * is reused next run.
   */
  async saveSession(
    targetId: number,
    data: Record<string, any>,
    opts: { status?: CrawlerAuthStatus; expiresAt?: Date } = {},
  ): Promise<CrawlSessionEntity> {
    const session = await this.getOrCreate(targetId);
    session.sessionData = data;
    session.authStatus = opts.status ?? CrawlerAuthStatus.LOGGED_IN;
    session.expiresAt = opts.expiresAt;
    session.lastError =
      session.authStatus === CrawlerAuthStatus.ERROR
        ? data?.lastError ?? 'Session blocked'
        : undefined;
    await this.persistAndFlush(session);
    return session;
  }

  async getStatus(targetId: number): Promise<CrawlSessionEntity> {
    const session = await this.getOrCreate(targetId);
    // Cheap, side-effecting expiry check so the dashboard auto-prompts re-login.
    if (await this.applyExpiry(session)) await this.persistAndFlush(session);
    return session;
  }

  /**
   * Reconcile a session against reality: expire it if past `expiresAt`, then
   * (if still logged in) ask the provider to validate it live. On failure the
   * session flips to LOGIN_REQUIRED so the dashboard prompts a re-login.
   */
  async reconcile(targetId: number): Promise<CrawlSessionEntity> {
    const session = await this.getOrCreate(targetId);
    let changed = await this.applyExpiry(session);

    if (session.authStatus === CrawlerAuthStatus.LOGGED_IN) {
      const target = await this.targetService.getByIdOrThrow(targetId);
      const auth = this.registry.get(target.siteKey).getAuthProvider();
      try {
        const status = await auth.checkSession(session.sessionData ?? {});
        if (status !== CrawlerAuthStatus.LOGGED_IN) {
          this.expire(session, 'Session is no longer valid');
          changed = true;
        }
      } catch (err: any) {
        this.logger.warn(
          `Session reconcile failed for target ${targetId}: ${
            err?.message ?? err
          }`,
        );
      }
    }

    if (changed) await this.persistAndFlush(session);
    return session;
  }

  /** Flip an expired logged-in session to LOGIN_REQUIRED. Returns true if changed. */
  private async applyExpiry(session: CrawlSessionEntity): Promise<boolean> {
    if (
      session.authStatus === CrawlerAuthStatus.LOGGED_IN &&
      session.expiresAt &&
      session.expiresAt.getTime() < Date.now()
    ) {
      this.expire(session, 'Session expired');
      return true;
    }
    return false;
  }

  private expire(session: CrawlSessionEntity, reason: string): void {
    session.authStatus = CrawlerAuthStatus.LOGIN_REQUIRED;
    session.sessionData = undefined;
    session.challengeRef = undefined;
    session.expiresAt = undefined;
    session.lastError = reason;
  }

  async startLogin(
    targetId: number,
    phone: string,
  ): Promise<CrawlSessionEntity> {
    const session = await this.getOrCreate(targetId);
    const target = await this.targetService.getByIdOrThrow(targetId);
    const auth = this.registry.get(target.siteKey).getAuthProvider();

    try {
      const challenge = await auth.startLogin({
        sessionId: this.sessionKey(targetId),
        phone,
      });
      session.phone = phone;
      session.challengeRef = challenge.challengeRef;
      session.authStatus = CrawlerAuthStatus.OTP_PENDING;
      session.lastError = undefined;
      await this.persistAndFlush(session);
      return session;
    } catch (err: any) {
      return this.fail(session, err);
    }
  }

  async verifyOtp(targetId: number, otp: string): Promise<CrawlSessionEntity> {
    const session = await this.getOrCreate(targetId);
    if (session.authStatus !== CrawlerAuthStatus.OTP_PENDING) {
      throw new CodedBadRequestException(
        'crawler.session.no_login_in_progress',
        'No login in progress. Start a login before submitting an OTP.',
      );
    }
    const target = await this.targetService.getByIdOrThrow(targetId);
    const auth = this.registry.get(target.siteKey).getAuthProvider();

    try {
      const result = await auth.submitOtp({
        sessionId: this.sessionKey(targetId),
        phone: session.phone,
        otp,
        challengeRef: session.challengeRef,
      });
      session.authStatus = result.status;
      session.sessionData = result.session ?? undefined;
      session.expiresAt = result.expiresAt ?? undefined;
      session.lastError =
        result.status === CrawlerAuthStatus.ERROR
          ? 'OTP verification failed'
          : undefined;
      await this.persistAndFlush(session);
      return session;
    } catch (err: any) {
      return this.fail(session, err);
    }
  }

  async logout(targetId: number): Promise<CrawlSessionEntity> {
    const session = await this.getOrCreate(targetId);
    const target = await this.targetService.getByIdOrThrow(targetId);
    const auth = this.registry.get(target.siteKey).getAuthProvider();

    if (session.sessionData) {
      try {
        await auth.logout(session.sessionData);
      } catch (err: any) {
        this.logger.warn(`Logout cleanup failed: ${err?.message ?? err}`);
      }
    }
    session.authStatus = CrawlerAuthStatus.LOGIN_REQUIRED;
    session.sessionData = undefined;
    session.challengeRef = undefined;
    session.expiresAt = undefined;
    await this.persistAndFlush(session);
    return session;
  }

  /**
   * Hard-reset the persisted browser profile for a target: destroy the
   * server-side Camoufox profile/cookies (`target-<id>`) and clear the local
   * session row back to LOGIN_REQUIRED. Unlike {@link logout}, this always
   * destroys the profile even when there's no stored `sessionData` (e.g. the
   * session was blocked or never warmed) — the next crawl starts from a clean
   * profile. Useful when a profile gets "stuck" CAPTCHA'd/blocked.
   */
  async resetSession(targetId: number): Promise<CrawlSessionEntity> {
    const session = await this.getOrCreate(targetId);
    try {
      await this.browser.destroySession(this.sessionKey(targetId));
    } catch (err: any) {
      this.logger.warn(
        `Reset: failed to destroy browser profile for target ${targetId}: ${
          err?.message ?? err
        }`,
      );
    }
    session.authStatus = CrawlerAuthStatus.LOGIN_REQUIRED;
    session.sessionData = undefined;
    session.challengeRef = undefined;
    session.expiresAt = undefined;
    session.lastError = undefined;
    await this.persistAndFlush(session);
    this.logger.log(`Reset persisted session for target ${targetId}.`);
    return session;
  }

  private async fail(
    session: CrawlSessionEntity,
    err: any,
  ): Promise<CrawlSessionEntity> {
    session.authStatus = CrawlerAuthStatus.ERROR;
    session.lastError = err?.message ?? String(err);
    await this.persistAndFlush(session);
    this.logger.warn(
      `Auth error for target ${session.target?.id}: ${session.lastError}`,
    );
    return session;
  }

  private sessionKey(targetId: number): string {
    return `target-${targetId}`;
  }
}
