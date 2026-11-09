import { ProductCapabilitiesService } from 'src/product-capabilities/product-capabilities.service';
import { HttpService } from '@nestjs/axios';
import { Injectable } from '@nestjs/common';
import { firstValueFrom } from 'rxjs';
import { OutboundTransportError } from 'src/libs/outbound/outbound.error.transport';

const GRAPH_BASE = 'https://graph.instagram.com/v21.0';
const MAX_PAGES = 50;

export interface InstagramCommentRecord {
  id: string;
  mediaId: string;
  parentId?: string;
  text: string;
  timestamp: Date;
  authorId?: string;
  authorUsername?: string;
}

export interface InstagramPublicReplyResult {
  id: string;
}

export class InstagramCommentError extends Error {
  constructor(
    readonly operation: 'read' | 'reply' | 'delete',
    message: string,
    readonly retryable: boolean,
    readonly detail?: string,
  ) {
    super(message);
    this.name = 'InstagramCommentError';
  }
}

interface GraphComment {
  id?: string | number;
  text?: string;
  timestamp?: string;
  from?: { id?: string | number; username?: string };
  media?: { id?: string | number };
}

/** Meta transport for the comment workspace; policy and persistence live elsewhere. */
@Injectable()
export class InstagramCommentsService {
  constructor(
    private readonly httpService: HttpService,
    private readonly availability: ProductCapabilitiesService,
  ) {}

  async readComment(
    token: string,
    commentId: string,
  ): Promise<InstagramCommentRecord> {
    this.availability.assertInstagram();
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${GRAPH_BASE}/${commentId}`, {
          params: {
            fields: 'id,text,timestamp,from,media',
            access_token: token,
          },
        }),
      );
      return this.parseComment(response.data, undefined);
    } catch (error) {
      this.rethrow('read', `Could not read comment ${commentId}`, error);
    }
  }

  async listComments(
    token: string,
    mediaId: string,
  ): Promise<InstagramCommentRecord[]> {
    this.availability.assertInstagram();
    try {
      const topLevel = await this.readPages(
        `${GRAPH_BASE}/${mediaId}/comments`,
        token,
      );
      const records: InstagramCommentRecord[] = [];

      for (const raw of topLevel) {
        const comment = this.parseComment(raw, mediaId);
        records.push(comment);
        const replies = await this.readPages(
          `${GRAPH_BASE}/${comment.id}/replies`,
          token,
        );
        records.push(
          ...replies.map((reply) => ({
            ...this.parseComment(reply, mediaId),
            parentId: comment.id,
          })),
        );
      }

      return records;
    } catch (error) {
      this.rethrow(
        'read',
        `Could not refresh comments for media ${mediaId}`,
        error,
      );
    }
  }

  async reply(
    token: string,
    commentId: string,
    message: string,
  ): Promise<InstagramPublicReplyResult> {
    this.availability.assertInstagram();
    try {
      const response = await firstValueFrom(
        this.httpService.post(`${GRAPH_BASE}/${commentId}/replies`, null, {
          params: { message, access_token: token },
        }),
      );
      if (!response.data?.id) throw new Error('Instagram omitted the reply id');
      return { id: String(response.data.id) };
    } catch (error) {
      this.rethrow('reply', `Could not reply to comment ${commentId}`, error);
    }
  }

  async delete(token: string, commentId: string): Promise<void> {
    this.availability.assertInstagram();
    try {
      const response = await firstValueFrom(
        this.httpService.delete(`${GRAPH_BASE}/${commentId}`, {
          params: { access_token: token },
        }),
      );
      if (response.data?.success !== true) {
        throw new Error('Instagram did not confirm comment deletion');
      }
    } catch (error) {
      this.rethrow('delete', `Could not delete comment ${commentId}`, error);
    }
  }

  private async readPages(url: string, token: string): Promise<GraphComment[]> {
    const items: GraphComment[] = [];
    let after: string | undefined;

    for (let page = 0; page < MAX_PAGES; page += 1) {
      const response = await firstValueFrom(
        this.httpService.get(url, {
          params: {
            fields: 'id,text,timestamp,from',
            limit: 50,
            access_token: token,
            ...(after ? { after } : {}),
          },
        }),
      );
      if (!Array.isArray(response.data?.data)) {
        throw new Error('Instagram returned malformed comment pagination');
      }
      items.push(...response.data.data);
      if (typeof response.data?.paging?.next !== 'string') break;
      const nextAfter = response.data?.paging?.cursors?.after;
      if (typeof nextAfter !== 'string' || nextAfter === after) {
        throw new Error('Instagram returned malformed comment pagination');
      }
      after = nextAfter;
    }

    return items;
  }

  private parseComment(
    raw: GraphComment,
    fallbackMediaId: string | undefined,
  ): InstagramCommentRecord {
    const id = raw?.id ? String(raw.id) : '';
    const mediaId = raw?.media?.id
      ? String(raw.media.id)
      : fallbackMediaId ?? '';
    const timestamp = new Date(raw?.timestamp ?? '');
    if (
      !id ||
      !mediaId ||
      typeof raw?.text !== 'string' ||
      Number.isNaN(timestamp.getTime())
    ) {
      throw new Error('Instagram returned a malformed comment record');
    }

    return {
      id,
      mediaId,
      text: raw.text,
      timestamp,
      authorId: raw.from?.id ? String(raw.from.id) : undefined,
      authorUsername: raw.from?.username,
    };
  }

  private rethrow(
    operation: InstagramCommentError['operation'],
    message: string,
    error: unknown,
  ): never {
    if (error instanceof OutboundTransportError) throw error;
    if (error instanceof InstagramCommentError) throw error;

    const status = (error as { response?: { status?: number } })?.response
      ?.status;
    const response = (error as { response?: { data?: unknown } })?.response
      ?.data;
    const detail = JSON.stringify(response ?? (error as Error)?.message ?? {})
      .replace(/access_token=[^&\s"'}]+/gi, 'access_token=[redacted]')
      .slice(0, 1000);

    throw new InstagramCommentError(
      operation,
      message,
      !status || status >= 500,
      detail,
    );
  }
}
