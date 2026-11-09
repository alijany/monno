import { Agent } from 'https';
import { HttpService } from '@nestjs/axios';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AxiosError, AxiosRequestConfig, AxiosResponse } from 'axios';
import { firstValueFrom } from 'rxjs';

export interface CheerioFetchResult {
  html: string;
  status: number;
  /** The response's final URL, after any redirects the request followed. */
  url: string;
}

export interface CheerioFetchBytesResult {
  bytes: Buffer;
  contentType?: string;
  status: number;
  url: string;
}

export class CheerioFetchError extends Error {
  constructor(
    message: string,
    readonly context: {
      url: string;
      status?: number;
      transient?: boolean;
      cause?: unknown;
    },
  ) {
    super(message);
    this.name = 'CheerioFetchError';
  }
}

/**
 * Plain HTTP GET + retry client for cheerio-based providers — the lightweight
 * counterpart to `CamofoxBrowserGateway`'s `request()` helper, minus the
 * sidecar/tab concerns. Same transient-failure classification and backoff
 * shape (network error, 429, 5xx, timeout => retry with `delay * 2 ** attempt`).
 *
 * Configuration (env, via ConfigService, all optional with fallbacks):
 *   CHEERIO_HTTP_TIMEOUT_MS      per-request timeout (default 15000)
 *   CHEERIO_HTTP_MAX_RETRIES     transient-failure retries (default 2)
 *   CHEERIO_HTTP_RETRY_DELAY_MS  base backoff between retries (default 500)
 *   CHEERIO_HTTP_USER_AGENT      request User-Agent header
 */
export class CheerioFetchClient {
  private readonly logger = new Logger(CheerioFetchClient.name);
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly retryDelayMs: number;
  private readonly userAgent: string;

  constructor(
    private readonly http: HttpService,
    private readonly configService: ConfigService,
  ) {
    this.timeoutMs = this.num('CHEERIO_HTTP_TIMEOUT_MS', 15_000);
    this.maxRetries = this.num('CHEERIO_HTTP_MAX_RETRIES', 2);
    this.retryDelayMs = this.num('CHEERIO_HTTP_RETRY_DELAY_MS', 500);
    this.userAgent =
      this.configService.get<string>('CHEERIO_HTTP_USER_AGENT') ??
      'Mozilla/5.0 (compatible; web-boilerplate-crawler/1.0)';
  }

  /** Fetch a page's HTML, retrying transient failures with backoff. */
  async fetch(
    url: string,
    opts: {
      headers?: Record<string, string>;
      httpsAgent?: Agent;
      signal?: AbortSignal;
    } = {},
  ): Promise<CheerioFetchResult> {
    const response = await this.request<string>(url, {
      method: 'get',
      url,
      timeout: this.timeoutMs,
      headers: { 'User-Agent': this.userAgent, ...opts.headers },
      responseType: 'text',
      httpsAgent: opts.httpsAgent,
      signal: opts.signal,
    });
    return {
      html: response.data,
      status: response.status,
      url: finalUrlOf(response, url),
    };
  }

  /** Fetch binary content with the same timeout, user agent and retry policy. */
  async fetchBytes(
    url: string,
    maxBytes: number,
  ): Promise<CheerioFetchBytesResult> {
    const response = await this.request<ArrayBuffer>(url, {
      method: 'get',
      url,
      timeout: this.timeoutMs,
      headers: { 'User-Agent': this.userAgent },
      responseType: 'arraybuffer',
      maxContentLength: maxBytes,
      maxBodyLength: maxBytes,
    });
    const bytes = Buffer.from(response.data);
    if (bytes.length > maxBytes) {
      throw new CheerioFetchError(`Fetch ${url} exceeded ${maxBytes} bytes`, {
        url,
        transient: false,
      });
    }
    const contentType = response.headers['content-type'];
    return {
      bytes,
      contentType: typeof contentType === 'string' ? contentType : undefined,
      status: response.status,
      url: finalUrlOf(response, url),
    };
  }

  private async request<T>(
    url: string,
    config: AxiosRequestConfig,
  ): Promise<AxiosResponse<T>> {
    let lastError: CheerioFetchError | undefined;

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        return await firstValueFrom(this.http.request<T>(config));
      } catch (err) {
        lastError = this.toFetchError(url, err);
        // An aborted run wants no further requests, retries included.
        const aborted = (config.signal as AbortSignal | undefined)?.aborted;
        if (
          aborted ||
          !lastError.context.transient ||
          attempt === this.maxRetries
        ) {
          break;
        }
        const delay = this.retryDelayMs * 2 ** attempt;
        this.logger.warn(
          `Fetch ${url} failed (attempt ${attempt + 1}/${
            this.maxRetries + 1
          }): ${lastError.message}; retrying in ${delay}ms`,
        );
        await this.sleep(delay);
      }
    }
    throw lastError;
  }

  private toFetchError(url: string, err: unknown): CheerioFetchError {
    const axiosErr = err as AxiosError;
    const status = axiosErr.response?.status;
    const exceededSize = /maxContentLength|maxBodyLength/i.test(
      axiosErr.message ?? '',
    );
    // No response => network/DNS/timeout; 5xx and 429 are retryable too.
    const transient =
      !exceededSize &&
      (!axiosErr.response ||
        status === 429 ||
        (status !== undefined && status >= 500) ||
        axiosErr.code === 'ECONNABORTED');
    return new CheerioFetchError(
      `Fetch ${url} failed${status ? ` (HTTP ${status})` : ''}: ${
        axiosErr.message ?? 'unknown error'
      }`,
      { url, status, transient, cause: err },
    );
  }

  private num(key: string, fallback: number): number {
    const raw = this.configService.get<string>(key);
    const n = raw === undefined ? NaN : Number(raw);
    return Number.isFinite(n) ? n : fallback;
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

/**
 * Where the response actually came from. Node's redirect follower records it
 * on the underlying response; relative links on a redirected page resolve
 * against this URL, not the one that was requested.
 */
function finalUrlOf(response: AxiosResponse, requested: string): string {
  const responseUrl = (
    response.request as { res?: { responseUrl?: unknown } } | undefined
  )?.res?.responseUrl;
  return typeof responseUrl === 'string' && responseUrl
    ? responseUrl
    : requested;
}
