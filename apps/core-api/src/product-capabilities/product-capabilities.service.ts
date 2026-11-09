import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CodedServiceUnavailableException } from 'src/libs/error/error.exception.coded';

/** Deployment policy, independent of membership and account grant health. */
@Injectable()
export class ProductCapabilitiesService {
  readonly instagram: boolean;
  readonly instagramActivatedAt: Date | null;

  constructor(config: ConfigService) {
    const enabled = config.get<string>('INSTAGRAM_ENABLED') === 'true';
    const value = config.get<string>('INSTAGRAM_ACTIVATED_AT') ?? '';
    const cutoff = new Date(value);
    // Require an ISO UTC instant and reject dates JS silently normalizes (Feb 30).
    const valid =
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value) &&
      Number.isFinite(cutoff.getTime()) &&
      cutoff.toISOString() ===
        value.replace(
          /(?:\.(\d{1,3}))?Z$/,
          (_, fraction: string | undefined) =>
            `.${(fraction ?? '').padEnd(3, '0')}Z`,
        ) &&
      cutoff.getTime() <= Date.now();
    this.instagram = enabled && valid;
    this.instagramActivatedAt = this.instagram ? cutoff : null;
    if (enabled && !valid) {
      new Logger(ProductCapabilitiesService.name).error(
        'Instagram disabled: set INSTAGRAM_ACTIVATED_AT to a valid nonfuture ISO UTC instant (YYYY-MM-DDTHH:mm:ss.sssZ). Keep it stable on restart; advance it only for deliberate reactivation.',
      );
    }
  }

  assertInstagram(): void {
    if (!this.instagram) {
      throw new CodedServiceUnavailableException(
        'instagram.feature.unavailable',
        'Instagram features are unavailable. Tour management remains available.',
      );
    }
  }

  isEligibleInstagramPlan(createdAt: Date): boolean {
    return this.instagram && createdAt >= this.instagramActivatedAt;
  }
}
