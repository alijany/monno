import { ProductCapabilitiesService } from 'src/product-capabilities/product-capabilities.service';
import { HttpService } from '@nestjs/axios';
import { Injectable, Logger } from '@nestjs/common';
import { OutboundTransportError } from 'src/libs/outbound/outbound.error.transport';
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

/** Where an attempt died. The planner maps these onto its failure reasons. */
export type PublishStage = 'quota' | 'container' | 'poll' | 'publish';

export interface PublishResult {
  containerId: string;
  igMediaId: string;
  permalink?: string;
}

/**
 * A failed publish attempt, tagged with the step it died on.
 *
 * The stage is the important part, not the message: everything up to and
 * including `poll` is safely retryable, and `publish` never is — by the time
 * `media_publish` has been called we cannot know whether a post exists, and
 * this API variant has no delete endpoint to clean up a duplicate with.
 */
export class InstagramPublishError extends Error {
  constructor(
    readonly stage: PublishStage,
    message: string,
    /** Meta's response body when there was one — kept verbatim for the panel. */
    readonly detail?: string,
  ) {
    super(message);
    this.name = 'InstagramPublishError';
  }
}

/**
 * Meta's errors are more useful raw than paraphrased; keep them readable — but
 * scrubbed. The token travels as a query parameter on every one of these calls,
 * and a failure detail ends up stored on a row and rendered in the panel.
 */
function describe(err: unknown): string {
  const response = (err as { response?: { data?: unknown } })?.response?.data;
  const raw = response
    ? JSON.stringify(response)
    : (err as Error)?.message ?? String(err);

  return raw.replace(/access_token=[^&\s"'}]+/gi, 'access_token=[redacted]');
}

/**
 * A proxy outage is not a Meta refusal, and every catch block below would
 * otherwise relabel it as one — turning "we could not reach Instagram" into
 * "Instagram rejected your post" on the agency's calendar.
 *
 * Rethrown untouched so the planner can act on the phase: `connect` never
 * reached Meta and is safe to re-arm, `inflight` is unknowable and is not.
 */
function rethrowTransport(err: unknown): void {
  if (err instanceof OutboundTransportError) throw err;
}

/**
 * The two-step publish flow (create container → poll → publish), run against
 * one account's token.
 *
 * The token is a parameter rather than config: E4-1 stores an encrypted
 * long-lived token per agency, and `InstagramAccountService.getAccessToken()`
 * is the only way to read it. This service stays credential-free so it can
 * never publish to "whichever account the environment happens to point at".
 */
@Injectable()
export class InstagramPublishService {
  private readonly logger = new Logger(InstagramPublishService.name);

  constructor(
    private readonly httpService: HttpService,
    private readonly availability: ProductCapabilitiesService,
  ) {}

  /**
   * Meta's own view of the 100/24h cap. **Advisory only** — `quota_usage` still
   * read `0` immediately after a confirmed publish (`docs/e2-state.md`), so the
   * planner counts its own published rows for the real guard and uses this for
   * display.
   */
  async getQuotaUsage(token: string): Promise<number | undefined> {
    this.availability.assertInstagram();
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${GRAPH_BASE}/me/content_publishing_limit`, {
          params: { access_token: token },
        }),
      );
      return response.data?.data?.[0]?.quota_usage;
    } catch (err) {
      this.logger.warn(`Could not read publishing limit: ${describe(err)}`);
      return undefined;
    }
  }

  async publishImage(
    token: string,
    imageUrl: string,
    caption?: string,
  ): Promise<PublishResult> {
    this.availability.assertInstagram();
    const containerId = await this.createContainer(token, imageUrl, caption);
    await this.waitForContainer(token, containerId);

    let igMediaId: string;
    try {
      const publishResponse = await firstValueFrom(
        this.httpService.post(`${GRAPH_BASE}/me/media_publish`, null, {
          params: { creation_id: containerId, access_token: token },
        }),
      );
      igMediaId = String(publishResponse.data.id);
    } catch (err) {
      rethrowTransport(err);
      throw new InstagramPublishError(
        'publish',
        `Publishing container ${containerId} was rejected`,
        describe(err),
      );
    }

    const permalink = await this.fetchPermalink(token, igMediaId);
    this.logger.log(
      `Published igMediaId=${igMediaId} permalink=${permalink ?? 'n/a'}`,
    );

    return { containerId, igMediaId, permalink };
  }

  private async createContainer(
    token: string,
    imageUrl: string,
    caption?: string,
  ): Promise<string> {
    try {
      const response = await firstValueFrom(
        this.httpService.post(`${GRAPH_BASE}/me/media`, null, {
          params: {
            image_url: imageUrl,
            ...(caption ? { caption } : {}),
            access_token: token,
          },
        }),
      );

      // Container/media ids exceed Number.MAX_SAFE_INTEGER; Meta returns them
      // quoted here, but coerce defensively so nothing downstream sees a number.
      const containerId = String(response.data.id);
      this.logger.log(`Media container created: ${containerId}`);
      return containerId;
    } catch (err) {
      rethrowTransport(err);
      throw new InstagramPublishError(
        'container',
        'Instagram refused to create the media container',
        describe(err),
      );
    }
  }

  /** Polls the container until Meta finishes fetching the media, or throws. */
  private async waitForContainer(
    token: string,
    containerId: string,
  ): Promise<void> {
    for (let attempt = 1; attempt <= POLL_MAX_ATTEMPTS; attempt++) {
      let response: { data: { status_code?: string; status?: string } };
      try {
        response = await firstValueFrom(
          this.httpService.get(`${GRAPH_BASE}/${containerId}`, {
            params: { fields: 'status_code,status', access_token: token },
          }),
        );
      } catch (err) {
        rethrowTransport(err);
        throw new InstagramPublishError(
          'poll',
          `Could not read the status of container ${containerId}`,
          describe(err),
        );
      }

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
        throw new InstagramPublishError(
          'poll',
          `Container ${containerId} unusable: status=${statusCode}`,
          response.data.status ?? statusCode,
        );
      }

      await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    }

    throw new InstagramPublishError(
      'poll',
      `Container ${containerId} still IN_PROGRESS after ${POLL_MAX_ATTEMPTS} polls`,
    );
  }

  private async fetchPermalink(
    token: string,
    igMediaId: string,
  ): Promise<string | undefined> {
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${GRAPH_BASE}/${igMediaId}`, {
          params: {
            fields: 'id,permalink,media_type,timestamp',
            access_token: token,
          },
        }),
      );
      return response.data.permalink;
    } catch (err) {
      // Non-fatal: the post exists even if the permalink read fails. Never turn
      // this into a failure — the post is already public and cannot be undone.
      this.logger.warn(
        `Could not read permalink for ${igMediaId}: ${describe(err)}`,
      );
      return undefined;
    }
  }
}
