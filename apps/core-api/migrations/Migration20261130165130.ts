'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20261130165130 extends Migration {

  async up() {
    this.addSql(`alter table "notification_entity" drop constraint if exists "notification_entity_event_check";`);

    this.addSql(`alter table "tour_order_entity" drop constraint if exists "tour_order_entity_status_check";`);

    this.addSql(`alter table "tour_order_transition_entity" drop constraint if exists "tour_order_transition_entity_kind_check";`);

    this.addSql(`alter table "notification_entity" add constraint "notification_entity_event_check" check("event" in ('agency_invitation', 'agency_ownership_transferred', 'scheduled_post_failed', 'agency_activated', 'agency_suspended', 'website_review_decided', 'tours_imported', 'lead_assigned', 'traveler_request_received', 'crawl_source_overdue', 'tour_order_requested', 'tour_order_confirmed', 'tour_order_declined', 'tour_order_paid', 'tour_order_final_confirmed', 'tour_order_refund_pending', 'tour_order_refund_requested', 'tour_order_refunded'));`);

    this.addSql(`alter table "tour_order_entity" add column "payable_id" int null, add column "paid_at" timestamptz null, add column "settlement_id" varchar(64) null, add column "paid_notified_at" timestamptz null, add column "final_decision_deadline" timestamptz null, add column "final_confirmed_at" timestamptz null, add column "refund_amount_minor" bigint null, add column "refund_reason" text check ("refund_reason" in ('agency_declined', 'agency_timeout')) null, add column "refund_requested_at" timestamptz null, add column "refunded_at" timestamptz null, add column "refund_transfer_reference" varchar(64) null, add column "refunded_by_id" int null;`);
    this.addSql(`alter table "tour_order_entity" add constraint "tour_order_entity_payable_id_foreign" foreign key ("payable_id") references "payable_entity" ("id") on update cascade on delete set null;`);
    this.addSql(`alter table "tour_order_entity" add constraint "tour_order_entity_refunded_by_id_foreign" foreign key ("refunded_by_id") references "user_entity" ("id") on update cascade on delete set null;`);
    this.addSql(`alter table "tour_order_entity" add constraint "tour_order_entity_status_check" check("status" in ('requested', 'awaiting_payment', 'confirmed', 'declined', 'canceled', 'expired', 'paid', 'refund_pending', 'refunded'));`);
    this.addSql(`alter table "tour_order_entity" add constraint "tour_order_entity_payable_id_unique" unique ("payable_id");`);
    this.addSql(`create index "tour_order_entity_status_final_decision_deadline_index" on "tour_order_entity" ("status", "final_decision_deadline");`);

    this.addSql(`alter table "tour_order_transition_entity" add constraint "tour_order_transition_entity_kind_check" check("kind" in ('requested', 'checkout_started', 'confirmed', 'declined', 'canceled', 'expired', 'paid', 'final_confirmed', 'refund_requested', 'refunded'));`);
  }

  async down() {
    this.addSql(`alter table "notification_entity" drop constraint if exists "notification_entity_event_check";`);

    this.addSql(`alter table "tour_order_entity" drop constraint if exists "tour_order_entity_status_check";`);

    this.addSql(`alter table "tour_order_entity" drop constraint "tour_order_entity_payable_id_foreign";`);
    this.addSql(`alter table "tour_order_entity" drop constraint "tour_order_entity_refunded_by_id_foreign";`);

    this.addSql(`alter table "tour_order_transition_entity" drop constraint if exists "tour_order_transition_entity_kind_check";`);

    this.addSql(`alter table "notification_entity" add constraint "notification_entity_event_check" check("event" in ('agency_invitation', 'agency_ownership_transferred', 'scheduled_post_failed', 'agency_activated', 'agency_suspended', 'website_review_decided', 'tours_imported', 'lead_assigned', 'traveler_request_received', 'crawl_source_overdue', 'tour_order_requested', 'tour_order_confirmed', 'tour_order_declined'));`);

    this.addSql(`alter table "tour_order_entity" drop constraint "tour_order_entity_payable_id_unique";`);
    this.addSql(`drop index "tour_order_entity_status_final_decision_deadline_index";`);
    this.addSql(`alter table "tour_order_entity" drop column "payable_id", drop column "paid_at", drop column "settlement_id", drop column "paid_notified_at", drop column "final_decision_deadline", drop column "final_confirmed_at", drop column "refund_amount_minor", drop column "refund_reason", drop column "refund_requested_at", drop column "refunded_at", drop column "refund_transfer_reference", drop column "refunded_by_id";`);

    this.addSql(`alter table "tour_order_entity" add constraint "tour_order_entity_status_check" check("status" in ('requested', 'awaiting_payment', 'confirmed', 'declined', 'canceled', 'expired', 'paid'));`);

    this.addSql(`alter table "tour_order_transition_entity" add constraint "tour_order_transition_entity_kind_check" check("kind" in ('requested', 'checkout_started', 'confirmed', 'declined', 'canceled', 'expired'));`);
  }

}
exports.Migration20261130165130 = Migration20261130165130;
