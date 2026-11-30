export enum NotificationStatus {
    PENDING = 'pending',
    SENT = 'sent',
    DELIVERED = 'delivered',
    FAILED = 'failed',
    CANCELED = 'canceled',
}

export enum NotificationType {
    SMS = 'sms',
    EMAIL = 'email',
    APP_PUSH = 'app_push',
    TELEGRAM_BOT = 'telegram_bot',
    SYSTEM = 'system',
}

export enum NotificationCategory {
    SYSTEM = 'system',
    GENERAL = 'general',
}

/**
 * What happened, which is what the surfaces render. Presentation is derived
 * from this field alone — never parsed out of `message`, which is free-form
 * copy. Rows written before typed events existed have no `event`, so every
 * consumer must handle its absence.
 */
export enum NotificationEvent {
    AGENCY_INVITATION = 'agency_invitation',
    AGENCY_OWNERSHIP_TRANSFERRED = 'agency_ownership_transferred',
    SCHEDULED_POST_FAILED = 'scheduled_post_failed',
    AGENCY_ACTIVATED = 'agency_activated',
    AGENCY_SUSPENDED = 'agency_suspended',
    WEBSITE_REVIEW_DECIDED = 'website_review_decided',
    TOURS_IMPORTED = 'tours_imported',
    LEAD_ASSIGNED = 'lead_assigned',
    TRAVELER_REQUEST_RECEIVED = 'traveler_request_received',
    CRAWL_SOURCE_OVERDUE = 'crawl_source_overdue',
    TOUR_ORDER_REQUESTED = 'tour_order_requested',
    TOUR_ORDER_CONFIRMED = 'tour_order_confirmed',
    TOUR_ORDER_DECLINED = 'tour_order_declined',
    TOUR_ORDER_PAID = 'tour_order_paid',
    TOUR_ORDER_FINAL_CONFIRMED = 'tour_order_final_confirmed',
    TOUR_ORDER_REFUND_PENDING = 'tour_order_refund_pending',
    TOUR_ORDER_REFUND_REQUESTED = 'tour_order_refund_requested',
    TOUR_ORDER_REFUNDED = 'tour_order_refunded',
    TOUR_ORDER_PAID_OUT = 'tour_order_paid_out',
}

export interface NotificationResponse {
    id: number;
    created_at: string;
    updated_at: string;
    message: string;
    event?: NotificationEvent | null;
    type: NotificationType;
    category: NotificationCategory;
    status: NotificationStatus;
    priority: 'low' | 'normal' | 'high';
    metadata: Record<string, unknown>;
    sentAt?: string;
    errorMessage?: string;
    isRead: boolean;
    readAt?: string | null;
    user?: number;
    recipientPhone?: string | null;
    recipientChatId?: string | null;
    link?: string;
}

export interface NotificationsFilters {
    page?: number;
    limit?: number;
    text?: string;
    status?: NotificationStatus;
    type?: NotificationType;
    category?: NotificationCategory;
    isRead?: boolean;
}

export interface GetNotificationsResponse {
    items: NotificationResponse[];
    meta: {
        page: number;
        limit: number;
        total: number;
        pageCount: number;
    };
}
