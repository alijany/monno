import { HttpModule } from '@nestjs/axios';
import { BullModule } from '@nestjs/bull';
import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module, OnModuleInit } from '@nestjs/common';
import { S3StorageModule } from '../storage/s3-storage.module';
import { BROWSER_GATEWAY, CRAWL_JOBS_QUEUE } from './crawler.constants';
import { CamofoxBrowserGateway } from './browser/camofox.browser.gateway';
import { CadvisorClient } from './metrics/cadvisor.client';
import { CrawlerMetricsController } from './metrics/crawler-metrics.controller';
import { ResourceMetricsService } from './metrics/resource-metrics.service';
import { CrawlJobController } from './jobs/crawl-job.controller';
import { CrawlJobEntity } from './jobs/crawl-job.entity';
import { CrawlJobProcessor } from './jobs/crawl-job.processor';
import { CrawlJobService } from './jobs/crawl-job.service';
import { CrawlGateRegistry } from './gate/crawl-gate.registry';
import { CrawlerProviderRegistry } from './providers/crawler-provider.registry';
import { CrawlScheduleController } from './scheduling/crawl-schedule.controller';
import { CrawlScheduleEntity } from './scheduling/crawl-schedule.entity';
import { CrawlScheduleService } from './scheduling/crawl-schedule.service';
import { CrawlResultSinkRegistry } from './sink/crawl-sink.registry';
import { CrawlSessionEntity } from './sessions/crawl-session.entity';
import { CrawlSessionService } from './sessions/crawl-session.service';
import { CrawlTargetController } from './targets/crawl-target.controller';
import { CrawlTargetEntity } from './targets/crawl-target.entity';
import { CrawlTargetService } from './targets/crawl-target.service';

/**
 * Generic, domain-agnostic crawling engine: targets, auth sessions, the Bull
 * job queue + worker, the browser gateway, and the provider/sink registries.
 *
 * It knows nothing about any specific site or domain entity. Domain modules
 * import this module and register their providers + sinks against the
 * exported registries.
 *
 * Extension points:
 *  - add a website   -> implement CrawlerProvider in a domain module + register
 *  - persist a domain -> implement CrawlResultSink in a domain module + register
 *  - stop a target    -> implement CrawlGate in a domain module + register
 *  - swap the browser -> change the BROWSER_GATEWAY useClass
 */
@Module({
  imports: [
    HttpModule,
    BullModule.registerQueue({
      name: CRAWL_JOBS_QUEUE,
      // Politeness: cap how many crawl jobs run per window across all targets.
      limiter: {
        max: Number(process.env.CRAWL_QUEUE_MAX ?? 5),
        duration: Number(process.env.CRAWL_QUEUE_DURATION_MS ?? 10_000),
      },
    }),
    MikroOrmModule.forFeature([
      CrawlTargetEntity,
      CrawlSessionEntity,
      CrawlJobEntity,
      CrawlScheduleEntity,
    ]),
    // Debug-mode screenshots are uploaded here (RustFS/S3).
    S3StorageModule,
  ],
  controllers: [
    CrawlTargetController,
    CrawlJobController,
    CrawlScheduleController,
    CrawlerMetricsController,
  ],
  providers: [
    // services
    CrawlTargetService,
    CrawlSessionService,
    CrawlJobService,
    CrawlScheduleService,
    // browser gateway (swap useClass to change backend)
    { provide: BROWSER_GATEWAY, useClass: CamofoxBrowserGateway },
    // registries (domain modules register providers/sinks here)
    CrawlerProviderRegistry,
    CrawlResultSinkRegistry,
    CrawlGateRegistry,
    // resource metrics (capacity model)
    CadvisorClient,
    ResourceMetricsService,
    // queue worker
    CrawlJobProcessor,
  ],
  exports: [
    CrawlTargetService,
    // Exported so a domain module can stand a target up complete — target,
    // recipe, and the schedule that actually makes it run — in one act.
    CrawlScheduleService,
    // Exported for the same reason, read-only: a domain telling its own users
    // whether reading their source is working needs the latest run, and asking
    // the engine for it beats querying the job table from outside.
    CrawlJobService,
    CrawlerProviderRegistry,
    CrawlResultSinkRegistry,
    CrawlGateRegistry,
    ResourceMetricsService,
    BROWSER_GATEWAY,
  ],
})
export class CrawlerModule implements OnModuleInit {
  constructor(private readonly metrics: ResourceMetricsService) {}

  onModuleInit(): void {
    // Begin continuous resource sampling as soon as the engine is wired up.
    this.metrics.start();
  }
}
