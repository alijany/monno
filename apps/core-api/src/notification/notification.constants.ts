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
  /** Platform admins: a configured source missed its expected refreshes. */
  CRAWL_SOURCE_OVERDUE = 'crawl_source_overdue',
}

export enum NotificationCategory {
  SYSTEM = 'system',
  GENERAL = 'general',
}
