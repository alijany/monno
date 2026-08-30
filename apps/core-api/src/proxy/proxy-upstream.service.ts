import { EntityRepository } from '@mikro-orm/core';
import { InjectRepository } from '@mikro-orm/nestjs/mikro-orm.common';
import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import {
  CodedNotFoundException,
  CodedServiceUnavailableException,
} from 'src/libs/error/error.exception.coded';
import { TokenCipherService } from 'src/libs/crypto/crypto.service.token-cipher';
import { BaseRepositoryService } from 'src/libs/orm/orm.repository.service.base';
import { ProxyUpstreamEntity } from './proxy-upstream.entity';
import { ProxyUriParser, XrayOutboundConfig } from './proxy-uri.parser';
import { proxyTagFor } from './proxy.constants';

/** One line's verdict, in the order the operator pasted them. */
export interface ProxyImportResult {
  line: number;
  imported: boolean;
  /** Present when imported — never the URI itself. */
  tag?: string;
  remark?: string;
  error?: string;
}

@Injectable()
export class ProxyUpstreamService extends BaseRepositoryService<ProxyUpstreamEntity> {
  private readonly logger = new Logger(ProxyUpstreamService.name);

  constructor(
    @InjectRepository(ProxyUpstreamEntity)
    protected repository: EntityRepository<ProxyUpstreamEntity>,
    private readonly cipher: TokenCipherService,
    private readonly parser: ProxyUriParser,
  ) {
    super(repository);
  }

  /**
   * Parse a pasted subscription blob and persist every line that parsed.
   *
   * Refuses outright when no encryption key is configured. A proxy URI is a
   * credential, and the fail-closed rule that governs the Instagram token
   * governs it too: a misconfigured server must break the import loudly rather
   * than quietly write a plaintext URI into the database.
   */
  async importUris(text: string): Promise<ProxyImportResult[]> {
    if (!this.cipher.isConfigured) {
      throw new CodedServiceUnavailableException(
        'proxy.upstream.encryption_unavailable',
        'TOKEN_ENCRYPTION_KEY is not configured — refusing to store a proxy URI in the clear.',
      );
    }

    const results: ProxyImportResult[] = [];

    for (const entry of this.parser.parseMany(text)) {
      if (!entry.parsed) {
        results.push({
          line: entry.line,
          imported: false,
          error: entry.error,
        });
        continue;
      }

      const { protocol, remark, host, port } = entry.parsed;
      const row = await this.persistWithTag({
        protocol,
        remark,
        host,
        port,
        uriEncrypted: this.cipher.encrypt(entry.uri),
      });

      results.push({
        line: entry.line,
        imported: true,
        tag: row.tag,
        remark: row.remark,
      });
    }

    return results;
  }

  async getByIdOrThrow(id: number): Promise<ProxyUpstreamEntity> {
    const row = await this.findOne({ id });
    if (!row) {
      throw new CodedNotFoundException(
        'proxy.upstream.not_found',
        `Proxy upstream ${id} not found`,
        { id },
      );
    }
    return row;
  }

  async setEnabled(id: number, enabled: boolean): Promise<ProxyUpstreamEntity> {
    const row = await this.getByIdOrThrow(id);
    row.enabled = enabled;
    await this.em.persistAndFlush(row);
    return row;
  }

  /**
   * The enabled rows, as the two sets a reconcile needs.
   *
   * `tags` is every enabled row; `outbounds` is only those whose URI could
   * actually be decrypted and parsed. Keeping them apart is what stops a
   * credential problem from becoming an outage: an unreadable row — a rotated
   * or missing `TOKEN_ENCRYPTION_KEY`, a URI whose protocol we no longer parse
   * — is still *desired*, so its tag must be protected from removal even
   * though it cannot be rebuilt. Collapsing these into one map made a key
   * change read as "the operator deleted everything", and the reconciler
   * dutifully tore working upstreams out of a running sidecar.
   */
  async enabledState(): Promise<{
    tags: Set<string>;
    outbounds: Map<string, XrayOutboundConfig>;
  }> {
    const [rows] = await this.findAll(
      { enabled: true },
      { orderBy: { id: 'ASC' } },
    );

    const tags = new Set<string>();
    const outbounds = new Map<string, XrayOutboundConfig>();

    for (const row of rows) {
      tags.add(row.tag);

      try {
        const parsed = this.parser.parse(this.cipher.decrypt(row.uriEncrypted));
        outbounds.set(row.tag, { tag: row.tag, ...parsed.outbound });
      } catch (err) {
        // The URI is a credential: report the tag and the error's *name*, never
        // its message, which could quote the value that failed to parse.
        this.logger.warn(
          `Upstream ${row.tag} could not be prepared (${
            (err as Error).name
          }); leaving it as-is this cycle.`,
        );
      }
    }

    return { tags, outbounds };
  }

  /**
   * Insert, then stamp the tag from the row's own id.
   *
   * `proxy-<id>` cannot be known before the insert, and the placeholder must
   * never be observable: the transaction is what guarantees a crash between the
   * two writes leaves no half-tagged row, and the random placeholder is what
   * stops two concurrent imports colliding on the unique index in the moment
   * before each gets its real tag.
   */
  private async persistWithTag(
    data: Omit<
      ProxyUpstreamEntity,
      | 'id'
      | 'created_at'
      | 'updated_at'
      | 'tag'
      | 'enabled'
      | 'uplinkBytes'
      | 'downlinkBytes'
    >,
  ): Promise<ProxyUpstreamEntity> {
    return this.withTransaction(async (em) => {
      const row = em.create(ProxyUpstreamEntity, {
        ...data,
        tag: `pending-${randomUUID()}`,
      });

      await em.persistAndFlush(row);
      row.tag = proxyTagFor(row.id);
      await em.flush();

      return row;
    });
  }
}
