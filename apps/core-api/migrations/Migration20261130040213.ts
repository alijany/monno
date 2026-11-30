'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20261130040213 extends Migration {

  async up() {
    this.addSql(`alter table "tour_entity" add column "seat_capacity" int null;`);

    this.addSql(`alter table "notification_entity" drop constraint if exists "notification_entity_event_check";`);

    this.addSql(`alter table "notification_entity" add constraint "notification_entity_event_check" check("event" in ('agency_invitation', 'agency_ownership_transferred', 'scheduled_post_failed', 'agency_activated', 'agency_suspended', 'website_review_decided', 'tours_imported', 'lead_assigned', 'traveler_request_received', 'crawl_source_overdue', 'tour_order_requested', 'tour_order_confirmed', 'tour_order_declined'));`);

    this.addSql(`create table "tour_order_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "reference" varchar(16) not null, "request_key" uuid not null, "fingerprint" varchar(64) not null, "traveler_id" int not null, "contact_phone" varchar(32) not null, "tour_id" int null, "tour_title" varchar(255) null, "variant_id" int null, "variant_label" varchar(255) null, "agency_id" int not null, "offer_id" int null, "path" text check ("path" in ('immediate', 'quote')) not null, "traveler_count" int not null, "traveler_note" text null, "status" text check ("status" in ('requested', 'awaiting_payment', 'confirmed', 'declined', 'canceled', 'expired', 'paid')) not null default 'requested', "held_seats" int not null default 0, "amount_minor" bigint null, "currency_code" varchar(3) null, "payment_deadline" timestamptz null, "decline_reason" text check ("decline_reason" in ('no_seats', 'price_changed', 'other')) null, "decline_note" text null, "cancellation_policy" text check ("cancellation_policy" in ('standard_package_v1')) not null, "policy_accepted_at" timestamptz not null, "partner_id" int null, "partner_attribution_id" int null, "commission_basis_points" int null, "confirmed_at" timestamptz null, "declined_at" timestamptz null, "canceled_at" timestamptz null, "expired_at" timestamptz null, "decided_by_id" int null);`);
    this.addSql(`alter table "tour_order_entity" add constraint "tour_order_entity_reference_unique" unique ("reference");`);
    this.addSql(`alter table "tour_order_entity" add constraint "tour_order_entity_request_key_unique" unique ("request_key");`);
    this.addSql(`create index "tour_order_entity_tour_id_index" on "tour_order_entity" ("tour_id");`);
    this.addSql(`create index "tour_order_entity_status_payment_deadline_index" on "tour_order_entity" ("status", "payment_deadline");`);
    this.addSql(`create index "tour_order_entity_traveler_id_created_at_index" on "tour_order_entity" ("traveler_id", "created_at");`);
    this.addSql(`create index "tour_order_entity_agency_id_status_created_at_index" on "tour_order_entity" ("agency_id", "status", "created_at");`);

    this.addSql(`create table "tour_order_transition_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "order_id" int not null, "agency_id" int not null, "kind" text check ("kind" in ('requested', 'checkout_started', 'confirmed', 'declined', 'canceled', 'expired')) not null, "actor_id" int null, "reason" text check ("reason" in ('no_seats', 'price_changed', 'other')) null);`);
    this.addSql(`create index "tour_order_transition_entity_order_id_index" on "tour_order_transition_entity" ("order_id");`);
    this.addSql(`create index "tour_order_transition_entity_agency_id_created_at_index" on "tour_order_transition_entity" ("agency_id", "created_at");`);

    this.addSql(`alter table "tour_order_entity" add constraint "tour_order_entity_traveler_id_foreign" foreign key ("traveler_id") references "user_entity" ("id") on update cascade;`);
    this.addSql(`alter table "tour_order_entity" add constraint "tour_order_entity_tour_id_foreign" foreign key ("tour_id") references "tour_entity" ("id") on update cascade on delete set null;`);
    this.addSql(`alter table "tour_order_entity" add constraint "tour_order_entity_variant_id_foreign" foreign key ("variant_id") references "tour_variant_entity" ("id") on update cascade on delete set null;`);
    this.addSql(`alter table "tour_order_entity" add constraint "tour_order_entity_agency_id_foreign" foreign key ("agency_id") references "agency_entity" ("id") on update cascade;`);
    this.addSql(`alter table "tour_order_entity" add constraint "tour_order_entity_offer_id_foreign" foreign key ("offer_id") references "partner_offer_entity" ("id") on update cascade on delete set null;`);
    this.addSql(`alter table "tour_order_entity" add constraint "tour_order_entity_partner_id_foreign" foreign key ("partner_id") references "partner_entity" ("id") on update cascade on delete set null;`);
    this.addSql(`alter table "tour_order_entity" add constraint "tour_order_entity_partner_attribution_id_foreign" foreign key ("partner_attribution_id") references "partner_attribution_entity" ("id") on update cascade on delete set null;`);
    this.addSql(`alter table "tour_order_entity" add constraint "tour_order_entity_decided_by_id_foreign" foreign key ("decided_by_id") references "user_entity" ("id") on update cascade on delete set null;`);

    this.addSql(`alter table "tour_order_transition_entity" add constraint "tour_order_transition_entity_order_id_foreign" foreign key ("order_id") references "tour_order_entity" ("id") on update cascade;`);
    this.addSql(`alter table "tour_order_transition_entity" add constraint "tour_order_transition_entity_agency_id_foreign" foreign key ("agency_id") references "agency_entity" ("id") on update cascade;`);
    this.addSql(`alter table "tour_order_transition_entity" add constraint "tour_order_transition_entity_actor_id_foreign" foreign key ("actor_id") references "user_entity" ("id") on update cascade on delete set null;`);
  }

  async down() {
    this.addSql(`alter table "tour_order_transition_entity" drop constraint "tour_order_transition_entity_order_id_foreign";`);

    this.addSql(`drop table if exists "tour_order_entity" cascade;`);

    this.addSql(`drop table if exists "tour_order_transition_entity" cascade;`);

    this.addSql(`alter table "notification_entity" drop constraint if exists "notification_entity_event_check";`);

    this.addSql(`alter table "notification_entity" add constraint "notification_entity_event_check" check("event" in ('agency_invitation', 'agency_ownership_transferred', 'scheduled_post_failed', 'agency_activated', 'agency_suspended', 'website_review_decided', 'tours_imported', 'lead_assigned', 'traveler_request_received', 'crawl_source_overdue'));`);

    this.addSql(`alter table "tour_entity" drop column "seat_capacity";`);
  }

}
exports.Migration20261130040213 = Migration20261130040213;
