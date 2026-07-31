import { HttpService } from '@nestjs/axios';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';

const GRAPH_BASE = 'https://graph.instagram.com/v21.0';

/** Container states reported by `status_code` while Meta fetches/processes the media. */
type ContainerStatus =
  | 'EXPIRED'
  | 'ERROR'
  | 'FINISHED'
  | 'IN_PROGRESS'
  | 'PUBLISHED';

const POLL_INTERVAL_MS = 2000;
const POLL_MAX_ATTEMPTS = 15;

export interface PublishResult {
  containerId: string;
  igMediaId: string;
  permalink?: string;
  quotaUsageBefore?: number;
}

/**
 * M0 spike: the two-step publish flow (create container -> poll -> publish).
 * Reads the tester token straight from config; M5 replaces that with the
 * per-account token off InstagramAccountEntity and moves scheduling into
 * BullMQ delayed jobs (the API has no native scheduling). See docs/e2-state.md.
 */
@Injectable()
export class InstagramPublishService {
  private readonly logger = new Logger(InstagramPublishService.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly httpService: HttpService,
  ) {}

  private get token(): string {
    return this.configService.get<string>('INSTAGRAM_TEST_ACCOUNT_TOKEN');
  }

  async getQuotaUsage(): Promise<number | undefined> {
    const response = await firstValueFrom(
      this.httpService.get(`${GRAPH_BASE}/me/content_publishing_limit`, {
        params: { access_token: this.token },
      }),
    );
    return response.data?.data?.[0]?.quota_usage;
  }

  async publishImage(
    imageUrl: string,
    caption?: string,
  ): Promise<PublishResult> {
    const quotaUsageBefore = await this.getQuotaUsage();

    const containerResponse = await firstValueFrom(
      this.httpService.post(`${GRAPH_BASE}/me/media`, null, {
        params: {
          image_url: imageUrl,
          ...(caption ? { caption } : {}),
          access_token: this.token,
        },
      }),
    );
    // Container/media ids exceed Number.MAX_SAFE_INTEGER; Meta returns them
    // quoted here, but coerce defensively so nothing downstream sees a number.
    const containerId = String(containerResponse.data.id);
    this.logger.log(`Media container created: ${containerId}`);

    await this.waitForContainer(containerId);

    const publishResponse = await firstValueFrom(
      this.httpService.post(`${GRAPH_BASE}/me/media_publish`, null, {
        params: { creation_id: containerId, access_token: this.token },
      }),
    );
    const igMediaId = String(publishResponse.data.id);

    const permalink = await this.fetchPermalink(igMediaId);
    this.logger.log(
      `Published igMediaId=${igMediaId} permalink=${permalink ?? 'n/a'}`,
    );

    return { containerId, igMediaId, permalink, quotaUsageBefore };
  }

  /** Polls the container until Meta finishes fetching the media, or throws. */
  private async waitForContainer(containerId: string): Promise<void> {
    for (let attempt = 1; attempt <= POLL_MAX_ATTEMPTS; attempt++) {
      const response = await firstValueFrom(
        this.httpService.get(`${GRAPH_BASE}/${containerId}`, {
          params: {
            fields: 'status_code,status',
            access_token: this.token,
          },
        }),
      );

      const statusCode = response.data.status_code as ContainerStatus;
      this.logger.log(
        `Container ${containerId} status=${statusCode} (attempt ${attempt}/${POLL_MAX_ATTEMPTS})`,
      );

      if (statusCode === 'FINISHED') return;

      if (
        statusCode === 'ERROR' ||
        statusCode === 'EXPIRED' ||
        statusCode === 'PUBLISHED'
      ) {
        throw new Error(
          `Container ${containerId} unusable: status=${statusCode} detail=${
            response.data.status ?? 'none'
          }`,
        );
      }

      await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    }

    throw new Error(
      `Container ${containerId} still IN_PROGRESS after ${POLL_MAX_ATTEMPTS} polls`,
    );
  }

  private async fetchPermalink(igMediaId: string): Promise<string | undefined> {
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${GRAPH_BASE}/${igMediaId}`, {
          params: {
            fields: 'id,permalink,media_type,timestamp',
            access_token: this.token,
          },
        }),
      );
      return response.data.permalink;
    } catch (err) {
      // Non-fatal: the post exists even if the permalink read fails.
      this.logger.warn(
        `Could not read permalink for ${igMediaId}: ${JSON.stringify(
          err?.response?.data ?? err.message,
        )}`,
      );
      return undefined;
    }
  }
}
