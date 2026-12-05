import { CreateRequestContext, MikroORM } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import {
  RATE_FETCH_TIMEOUT_MS,
  RATE_MAX_AGE_MS,
  RATE_PROVIDER,
  RATE_PROVIDER_SLUGS,
  RATE_PROVIDER_URL,
  RATE_REFRESH_INTERVAL_MS,
  RATE_REFRESH_SLACK_MS,
} from './exchange-rate.constants';
import { RateQuote, RateTable } from './exchange-rate.convert';
import { ExchangeRateEntity } from './exchange-rate.entity';

/** The provider's documented `/v1/prices` success body, as far as we read it. */
interface ProviderPrices {
  status?: unknown;
  data?: Record<
    string,
    { symbol?: string; price_irt?: number | null; updated_at?: string | null }
  >;
}

/**
 * Keeps toman rates for the foreign currencies tours are priced in, and
 * answers which rates are current enough to charge with.
 *
 * The provider allows 300 calls a day, so a call is spaced by the newest
 * stored `checkedAt`, not by process memory: a restart or a second process
 * reads the same evidence and does not call again. A transaction-scoped
 * advisory lock keeps two processes from calling at the same moment.
 * Without `EXCHANGE_RATE_API_KEY` nothing is fetched, and foreign-currency
 * tours simply stay on the agency-quote path.
 */
@Injectable()
export class ExchangeRateService implements OnApplicationBootstrap {
  private readonly logger = new Logger(ExchangeRateService.name);
  private warnedMissingKey = false;
  /** Failures cost no credit, but are still not retried within the interval. */
  private lastFailureAt = 0;

  constructor(
    // Required by @CreateRequestContext: bootstrap and cron run outside HTTP.
    private readonly orm: MikroORM,
    private readonly em: EntityManager,
    private readonly config: ConfigService,
  ) {}

  @CreateRequestContext()
  async onApplicationBootstrap(): Promise<void> {
    await this.refreshIfDue();
  }

  @Cron(CronExpression.EVERY_5_MINUTES)
  @CreateRequestContext()
  async tick(): Promise<void> {
    await this.refreshIfDue();
  }

  /** The newest rate per currency the provider updated within the max age. */
  async currentRates(now = new Date()): Promise<RateTable> {
    const rows = await this.em
      .fork()
      .find(
        ExchangeRateEntity,
        { observedAt: { $gte: new Date(now.getTime() - RATE_MAX_AGE_MS) } },
        { orderBy: { observedAt: 'DESC', id: 'DESC' } },
      );
    const table = new Map<string, RateQuote>();
    for (const row of rows) {
      if (table.has(row.currency)) continue;
      table.set(row.currency, {
        currency: row.currency,
        toman: Number(row.tomanRate),
        observedAt: row.observedAt,
      });
    }
    return table;
  }

  /** Fetch and store rates when the interval since the last fetch has passed. */
  async refreshIfDue(): Promise<void> {
    const key = this.config.get<string>('EXCHANGE_RATE_API_KEY');
    if (!key) {
      if (!this.warnedMissingKey) {
        this.logger.warn(
          'EXCHANGE_RATE_API_KEY is not set: foreign-currency tours cannot be converted to toman.',
        );
        this.warnedMissingKey = true;
      }
      return;
    }
    const now = Date.now();
    if (now - this.lastFailureAt < RATE_REFRESH_INTERVAL_MS) return;

    try {
      await this.em.fork().transactional(async (tx) => {
        const [lock] = await tx.execute<{ locked: boolean }[]>(
          'SELECT pg_try_advisory_xact_lock(hashtext(?)) AS locked',
          ['exchange-rate-refresh'],
        );
        if (!lock?.locked) return;
        const [last] = await tx.find(
          ExchangeRateEntity,
          {},
          { orderBy: { checkedAt: 'DESC' }, limit: 1 },
        );
        const due = RATE_REFRESH_INTERVAL_MS - RATE_REFRESH_SLACK_MS;
        if (last && now - last.checkedAt.getTime() < due) return;
        const quotes = await this.fetchQuotes(key);
        const checkedAt = new Date();
        for (const quote of quotes) {
          const existing = await tx.findOne(ExchangeRateEntity, {
            currency: quote.currency,
            observedAt: quote.observedAt,
          });
          if (existing) {
            existing.checkedAt = checkedAt;
            continue;
          }
          tx.persist(
            tx.create(ExchangeRateEntity, {
              currency: quote.currency,
              tomanRate: quote.toman,
              source: RATE_PROVIDER,
              observedAt: quote.observedAt,
              checkedAt,
            }),
          );
        }
        await tx.flush();
      });
    } catch (error) {
      this.lastFailureAt = now;
      this.logger.warn(
        `Exchange-rate refresh failed: ${(error as Error).message}`,
      );
    }
  }

  private async fetchQuotes(key: string): Promise<RateQuote[]> {
    const bySlug = new Map(
      Object.entries(RATE_PROVIDER_SLUGS).map(([code, slug]) => [slug, code]),
    );
    const url = `${RATE_PROVIDER_URL}?slugs=${[...bySlug.keys()].join(',')}`;
    const response = await fetch(url, {
      headers: { 'X-API-Key': key, Accept: 'application/json' },
      signal: AbortSignal.timeout(RATE_FETCH_TIMEOUT_MS),
    });
    const body = (await response
      .json()
      .catch(() => null)) as ProviderPrices | null;
    if (!response.ok || body?.status !== 'success' || !body.data) {
      const detail = JSON.stringify(body?.status ?? null);
      throw new Error(`provider answered ${response.status} ${detail}`);
    }

    const quotes: RateQuote[] = [];
    for (const [slug, entry] of Object.entries(body.data)) {
      const currency = bySlug.get(slug);
      const toman = entry?.price_irt;
      const observedAt = entry?.updated_at ? new Date(entry.updated_at) : null;
      if (
        !currency ||
        typeof toman !== 'number' ||
        !(toman > 0) ||
        !observedAt ||
        Number.isNaN(observedAt.getTime())
      ) {
        continue;
      }
      quotes.push({ currency, toman, observedAt });
    }
    return quotes;
  }
}
