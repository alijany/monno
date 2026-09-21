export type CommentFilter = 'all' | 'needs_reply';
export type CommentDirection = 'customer' | 'business';
export type CommentSendStatus =
  | 'received'
  | 'pending'
  | 'sent'
  | 'failed'
  | 'unknown';
export type AutomationStatus = 'pending' | 'sent' | 'failed' | 'unknown';

export interface InboxPost {
  id: number;
  scheduledPostId: number;
  igMediaId: string;
  caption?: string;
  permalink?: string;
  assetUrl: string;
  publishedAt: string;
  commentCount: number;
  needsReplyCount: number;
}

export interface InboxPostsResponse {
  connected: boolean;
  commentsReady: boolean;
  items: InboxPost[];
}

export interface CommentAutomation {
  status: AutomationStatus;
  message?: string;
  sentAt?: string;
}

export interface InboxComment {
  id: number;
  igCommentId?: string;
  parentIgCommentId?: string;
  direction: CommentDirection;
  sendStatus: CommentSendStatus;
  authorUsername?: string;
  text?: string;
  commentedAt?: string;
  sentAt?: string;
  deleted: boolean;
  automation?: CommentAutomation;
  replies: InboxComment[];
}

export interface InboxCommentsResponse {
  items: InboxComment[];
  total: number;
  page: number;
  limit: number;
}

export const automationTone: Record<AutomationStatus, string> = {
  pending: 'bg-sky-50 text-sky-700 ring-sky-100',
  sent: 'bg-emerald-50 text-emerald-700 ring-emerald-100',
  failed: 'bg-red-50 text-red-700 ring-red-100',
  unknown: 'bg-slate-50 text-slate-600 ring-slate-200',
};

export const sendTone: Record<CommentSendStatus, string> = {
  received: 'bg-slate-50 text-slate-600 ring-slate-200',
  pending: 'bg-sky-50 text-sky-700 ring-sky-100',
  sent: 'bg-emerald-50 text-emerald-700 ring-emerald-100',
  failed: 'bg-red-50 text-red-700 ring-red-100',
  unknown: 'bg-slate-50 text-slate-600 ring-slate-200',
};

