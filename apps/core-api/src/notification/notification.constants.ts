export enum NotificationType {
  SMS = 'sms',
  EMAIL = 'email',
  APP_PUSH = 'app_push',
  TELEGRAM_BOT = 'telegram_bot',
  SYSTEM = 'system',
}

export enum NotificationStatus {
  PENDING = 'pending',
  SENT = 'sent',
  DELIVERED = 'delivered',
  FAILED = 'failed',
  CANCELED = 'canceled',
}

export enum NotificationTemplate {
  LEAD_ASSIGNED = 'lead_assigned',
  AD_ENDED = 'ad_ended',
  PAYMENT_RECEIVED = 'payment_received',
  WELCOME = 'welcome',
  OTP = 'otp',
}

/**
 * What happened, as a name the frontend can map to an icon, a label and an
 * urgency. Presentation is derived from this field — never parsed out of the
 * message, which is free-form English copy that changes without warning.
 */
export enum NotificationEvent {
  AGENCY_INVITATION = 'agency_invitation',
  AGENCY_OWNERSHIP_TRANSFERRED = 'agency_ownership_transferred',
  SCHEDULED_POST_FAILED = 'scheduled_post_failed',
  AGENCY_ACTIVATED = 'agency_activated',
  AGENCY_SUSPENDED = 'agency_suspended',
  WEBSITE_REVIEW_DECIDED = 'website_review_decided',
  TOURS_IMPORTED = 'tours_imported',
  /** The newly assigned member: someone else made them responsible for a lead. */
  LEAD_ASSIGNED = 'lead_assigned',
  /** Every accepted agency member: a traveler asked about one of its tours. */
  TRAVELER_REQUEST_RECEIVED = 'traveler_request_received',
  /** Platform admins: a configured source missed its expected refreshes. */
  CRAWL_SOURCE_OVERDUE = 'crawl_source_overdue',
  /** Every accepted agency member: a traveler asked to book on the quote path. */
  TOUR_ORDER_REQUESTED = 'tour_order_requested',
  /** The traveler, escalated: the agency confirmed their booking at a price. */
  TOUR_ORDER_CONFIRMED = 'tour_order_confirmed',
  /** The traveler, escalated: the agency declined their booking request. */
  TOUR_ORDER_DECLINED = 'tour_order_declined',
  /**
   * The traveler (escalated) and every accepted agency member: a booking was
   * paid. On the immediate path the agency must now confirm it.
   */
  TOUR_ORDER_PAID = 'tour_order_paid',
  /** The traveler, escalated: the agency confirmed a paid booking. */
  TOUR_ORDER_FINAL_CONFIRMED = 'tour_order_final_confirmed',
  /** The traveler, escalated: a paid booking will be refunded in full. */
  TOUR_ORDER_REFUND_PENDING = 'tour_order_refund_pending',
  /** Platform admins: a refund is waiting for a manual transfer. */
  TOUR_ORDER_REFUND_REQUESTED = 'tour_order_refund_requested',
  /** The traveler, escalated: the refund transfer was recorded. */
  TOUR_ORDER_REFUNDED = 'tour_order_refunded',
  TOUR_ORDER_PAID_OUT = 'tour_order_paid_out',
}

export enum NotificationCategory {
  SYSTEM = 'system',
  GENERAL = 'general',
}
