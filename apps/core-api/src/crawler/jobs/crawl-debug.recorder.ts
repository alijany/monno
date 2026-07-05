import { Logger } from '@nestjs/common';
import { S3StorageService } from '../../storage/s3-storage.service';
import { CrawlDebugInput } from '../providers/crawler-provider.interface';
import { CrawlDebugStep } from './crawl-job.entity';

/**
 * Collects a job's debug breadcrumbs and turns them into persistable
 * {@link CrawlDebugStep}s: any attached screenshot is uploaded to object
 * storage (RustFS/S3) and replaced with its public URL, so the job row only
 * carries small metadata + links.
 *
 * One instance per job; created by the processor only when the job runs in
 * debug mode. Failures (e.g. an upload error) never throw — debugging must not
 * be able to fail the crawl it's observing.
 */
export class CrawlDebugRecorder {
  private readonly steps: CrawlDebugStep[] = [];
  private seq = 0;

  constructor(
    private readonly s3: S3StorageService,
    private readonly jobId: number,
    private readonly logger: Logger,
  ) {}

  /** Record one step; uploads its screenshot if present. Never throws. */
  async record(input: CrawlDebugInput): Promise<void> {
    const step: CrawlDebugStep = {
      name: input.name,
      at: new Date().toISOString(),
      info: input.info,
      url: input.url,
      level: input.level ?? 'info',
    };

    const shot = input.screenshot;
    if (shot?.data) {
      try {
        const buffer = Buffer.from(shot.data, 'base64');
        const mimeType = shot.mimeType || 'image/png';
        const ext = mimeType.includes('jpeg') ? 'jpg' : 'png';
        const idx = String(++this.seq).padStart(2, '0');
        const filename = `${idx}-${Date.now()}.${ext}`;
        step.screenshotUrl = await this.s3.uploadBuffer(
          buffer,
          filename,
          mimeType,
          `crawler-debug/job-${this.jobId}`,
        );
      } catch (err: any) {
        this.logger.warn(
          `Debug screenshot upload failed (job ${this.jobId}, step ${
            input.name
          }): ${err?.message ?? err}`,
        );
      }
    }

    this.steps.push(step);
  }

  getSteps(): CrawlDebugStep[] {
    return this.steps;
  }
}
