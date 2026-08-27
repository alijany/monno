import { EntityRepository } from '@mikro-orm/core';
import { InjectRepository } from '@mikro-orm/nestjs/mikro-orm.common';
import { Injectable, Logger } from '@nestjs/common';
import { AgencyEntity } from 'src/agency/agency.entity';
import { AgencyService } from 'src/agency/agency.service';
import { BaseRepositoryService } from 'src/libs/orm/orm.repository.service.base';
import { TokenCipherService } from 'src/libs/crypto/crypto.service.token-cipher';
import { InstagramAccountEntity } from './instagram-account.entity';
import { InstagramAccountStatus } from './instagram.constants';
import {
  CodedConflictException,
  CodedNotFoundException,
} from 'src/libs/error/error.exception.coded';

export interface ConnectedProfile {
  igUserId: string;
  appScopedId?: string;
  username: string;
  accountType?: string;
  accessToken: string;
  expiresInSeconds?: number;
  scopes: string[];
}

/**
 * Owns the agency ↔ Instagram account link: who is connected, whether the
 * connection is still usable, and the encrypted token every outbound call will
 * read (M5 onwards).
 *
 * One connected account per agency in v1. Multi-account is post-MVP, and the
 * restraint is deliberate: this API variant has **no delete-media endpoint**
 * (docs/e2-state.md), so publishing to the wrong account cannot be undone. One
 * unambiguous account is a safety property, not a simplification.
 */
@Injectable()
export class InstagramAccountService extends BaseRepositoryService<InstagramAccountEntity> {
  private readonly logger = new Logger(InstagramAccountService.name);

  constructor(
    @InjectRepository(InstagramAccountEntity)
    protected repository: EntityRepository<InstagramAccountEntity>,
    private readonly agencyService: AgencyService,
    private readonly tokenCipher: TokenCipherService,
  ) {
    super(repository);
  }

  /** The agency's live connection (connected or expired), or null once disconnected. */
  findForAgency(agencyId: number): Promise<InstagramAccountEntity | null> {
    return this.findOne(
      {
        agency: agencyId,
        status: { $ne: InstagramAccountStatus.REVOKED },
      },
      { orderBy: { created_at: 'DESC' } },
    );
  }

  /**
   * Store (or refresh) the grant. Reconnecting the same account replaces its
   * token in place — which is exactly what an expiring token needs.
   */
  async connect(
    agency: AgencyEntity,
    profile: ConnectedProfile,
  ): Promise<InstagramAccountEntity> {
    const tokenExpiresAt = profile.expiresInSeconds
      ? new Date(Date.now() + profile.expiresInSeconds * 1000)
      : undefined;

    const existingForIgUser = await this.findOne({
      igUserId: profile.igUserId,
    });

    // Someone else's live connection: refuse rather than silently move the
    // account between agencies. Both parties would otherwise think they own it.
    if (
      existingForIgUser &&
      existingForIgUser.agency.id !== agency.id &&
      existingForIgUser.status === InstagramAccountStatus.CONNECTED
    ) {
      throw new CodedConflictException(
        'instagram.account.linked_elsewhere',
        'This Instagram account is already connected to another agency.',
      );
    }

    const current = await this.findForAgency(agency.id);
    if (current && current.igUserId !== profile.igUserId) {
      this.logger.log(
        `Agency ${agency.id} switching Instagram account ${current.igUserId} -> ${profile.igUserId}`,
      );
      this.revokeInMemory(current);
    }

    const channel = await this.agencyService.recordInstagramChannel(
      agency,
      profile.username,
    );

    const account =
      existingForIgUser ??
      this.repository.create({
        agency,
        igUserId: profile.igUserId,
        username: profile.username,
        status: InstagramAccountStatus.CONNECTED,
      });

    account.agency = agency;
    account.channel = channel;
    account.username = profile.username;
    account.appScopedId = profile.appScopedId;
    account.accountType = profile.accountType;
    account.accessTokenEncrypted = this.tokenCipher.encrypt(
      profile.accessToken,
    );
    account.tokenExpiresAt = tokenExpiresAt;
    account.scopes = profile.scopes;
    account.status = InstagramAccountStatus.CONNECTED;
    account.connectedAt = new Date();
    account.disconnectedAt = undefined;

    await this.em.persistAndFlush(account);

    this.logger.log(
      `Instagram account @${account.username} (${account.igUserId}) connected to agency ${agency.id}`,
    );

    return account;
  }

  /** Drops the credential; keeps the row so the connection history survives. */
  async disconnect(agencyId: number): Promise<void> {
    const account = await this.findForAgency(agencyId);
    if (!account) {
      throw new CodedNotFoundException(
        'instagram.account.not_connected',
        'No Instagram account is connected.',
      );
    }

    this.revokeInMemory(account);
    await this.em.persistAndFlush(account);

    this.logger.log(
      `Instagram account @${account.username} disconnected from agency ${agencyId}`,
    );
  }

  /**
   * The only way to read a stored token. Throws instead of returning an unusable
   * value, so a caller can never accidentally hit Meta with an empty string.
   */
  getAccessToken(account: InstagramAccountEntity): string {
    if (
      account.status !== InstagramAccountStatus.CONNECTED ||
      !account.accessTokenEncrypted
    ) {
      throw new CodedNotFoundException(
        'instagram.account.connection_invalid',
        'The Instagram connection is not valid.',
      );
    }

    return this.tokenCipher.decrypt(account.accessTokenEncrypted);
  }

  private revokeInMemory(account: InstagramAccountEntity): void {
    account.status = InstagramAccountStatus.REVOKED;
    account.accessTokenEncrypted = undefined;
    account.disconnectedAt = new Date();
  }
}
