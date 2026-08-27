import { Injectable } from '@nestjs/common';
import { AgencyService } from 'src/agency/agency.service';
import {
  CrawlBlockReason,
  CrawlGate,
} from 'src/crawler/gate/crawl-gate.interface';
import { CrawlTargetEntity } from 'src/crawler/targets/crawl-target.entity';

/**
 * The `agency-site` half of {@link CrawlGate}: an agency website is read only
 * while the business behind it is still allowed to be read
 * (docs/engine/e4-agency-shell.md §2.10).
 *
 * It answers with the agency's own records rather than a flag copied onto the
 * target, and it lives here for the same reason the setup service does — this
 * is the boundary that already composes an agency decision with the crawl
 * engine, and keeping it here is what lets `agency/` stay ignorant of
 * extraction and the engine stay ignorant of both.
 *
 * Consent (`optIn`) is deliberately not re-checked here: `TourSink` refuses to
 * ingest without it, which is the rule's one enforcement point, and a second
 * copy of it is a second thing to keep in step.
 */
@Injectable()
export class AgencySiteCrawlGate implements CrawlGate {
  constructor(private readonly agencies: AgencyService) {}

  blockReason(target: CrawlTargetEntity): Promise<CrawlBlockReason | null> {
    return this.agencies.crawlBlockReason(target.id);
  }
}
