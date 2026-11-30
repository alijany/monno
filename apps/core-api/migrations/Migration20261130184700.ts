'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20261130184700 extends Migration {

  async up() {
    this.addSql(`alter table "notification_entity" drop constraint if exists "notification_entity_event_check";`);

    this.addSql(`alter table "tour_order_transition_entity" drop constraint if exists "tour_order_transition_entity_kind_check";`);

    this.addSql(`alter table "notification_entity" add constraint "notification_entity_event_check" check("event" in ('agency_invitation', 'agency_ownership_transferred', 'scheduled_post_failed', 'agency_activated', 'agency_suspended', 'website_review_decided', 'tours_imported', 'lead_assigned', 'traveler_request_received', 'crawl_source_overdue', 'tour_order_requested', 'tour_order_confirmed', 'tour_order_declined', 'tour_order_paid', 'tour_order_final_confirmed', 'tour_order_refund_pending', 'tour_order_refund_requested', 'tour_order_refunded', 'tour_order_paid_out'));`);

    this.addSql(`alter table "tour_order_entity" add column "payout_amount_minor" bigint null, add column "payout_transfer_reference" varchar(64) null, add column "paid_out_at" timestamptz null, add column "paid_out_by_id" int null;`);
    this.addSql(`alter table "tour_order_entity" add constraint "tour_order_entity_paid_out_by_id_foreign" foreign key ("paid_out_by_id") references "user_entity" ("id") on update cascade on delete set null;`);

    this.addSql(`alter table "tour_order_transition_entity" add constraint "tour_order_transition_entity_kind_check" check("kind" in ('requested', 'checkout_started', 'confirmed', 'declined', 'canceled', 'expired', 'paid', 'final_confirmed', 'refund_requested', 'refunded', 'paid_out'));`);
  }

  async down() {
    this.addSql(`alter table "notification_entity" drop constraint if exists "notification_entity_event_check";`);

    this.addSql(`alter table "tour_order_entity" drop constraint "tour_order_entity_paid_out_by_id_foreign";`);

    this.addSql(`alter table "tour_order_transition_entity" drop constraint if exists "tour_order_transition_entity_kind_check";`);

    this.addSql(`alter table "notification_entity" add constraint "notification_entity_event_check" check("event" in ('agency_invitation', 'agency_ownership_transferred', 'scheduled_post_failed', 'agency_activated', 'agency_suspended', 'website_review_decided', 'tours_imported', 'lead_assigned', 'traveler_request_received', 'crawl_source_overdue', 'tour_order_requested', 'tour_order_confirmed', 'tour_order_declined', 'tour_order_paid', 'tour_order_final_confirmed', 'tour_order_refund_pending', 'tour_order_refund_requested', 'tour_order_refunded'));`);

    this.addSql(`alter table "tour_order_entity" drop column "payout_amount_minor", drop column "payout_transfer_reference", drop column "paid_out_at", drop column "paid_out_by_id";`);

    this.addSql(`alter table "tour_order_transition_entity" add constraint "tour_order_transition_entity_kind_check" check("kind" in ('requested', 'checkout_started', 'confirmed', 'declined', 'canceled', 'expired', 'paid', 'final_confirmed', 'refund_requested', 'refunded'));`);
  }

}
exports.Migration20261130184700 = Migration20261130184700;
