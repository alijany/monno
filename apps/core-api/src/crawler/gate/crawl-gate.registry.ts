import { Injectable, Logger } from '@nestjs/common';
import { CrawlTargetEntity } from '../targets/crawl-target.entity';
import { CrawlBlockReason, CrawlGate } from './crawl-gate.interface';

/**
 * Lookup of {@link CrawlGate}s by `siteKey`, mirroring
 * {@link CrawlResultSinkRegistry}: registration is explicit, called from a
 * domain module's bootstrap, so the engine never imports domain code.
 *
 * A site with no registered gate is not blocked. That is the honest default for
 * a domain-agnostic engine — a test website registered by hand has no business
 * behind it to be suspended — and it is why gates say *why* rather than
 * yes/no: an absent gate and a passing gate are the same answer, and the reason
 * is what the refusal has to carry.
 */
@Injectable()
export class CrawlGateRegistry {
  private readonly logger = new Logger(CrawlGateRegistry.name);
  private readonly gates = new Map<string, CrawlGate>();

  register(siteKey: string, gate: CrawlGate): void {
    this.gates.set(siteKey, gate);
    this.logger.log(`Registered crawl gate for site: ${siteKey}`);
  }

  /** Why this target must not run, or `null` — including when it has no gate. */
  async blockReason(
    target: CrawlTargetEntity,
  ): Promise<CrawlBlockReason | null> {
    const gate = this.gates.get(target.siteKey);
    return gate ? gate.blockReason(target) : null;
  }
}
