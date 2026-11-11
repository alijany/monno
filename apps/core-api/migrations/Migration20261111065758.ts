'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20261111065758 extends Migration {

  async up() {
    this.addSql(`alter table "lead_entity" drop constraint if exists "lead_entity_capture_method_check";`);
    this.addSql(`alter table "lead_entity" add constraint "lead_entity_capture_method_check" check("capture_method" in ('manual', 'traveler_request'));`);

    this.addSql(`alter table "notification_entity" drop constraint if exists "notification_entity_event_check";`);
    this.addSql(`alter table "notification_entity" add constraint "notification_entity_event_check" check("event" in ('agency_invitation', 'agency_ownership_transferred', 'scheduled_post_failed', 'agency_activated', 'agency_suspended', 'website_review_decided', 'tours_imported', 'lead_assigned', 'traveler_request_received', 'crawl_source_overdue'));`);

    this.addSql(`create table "traveler_request_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "agency_id" int not null, "tour_id" int null, "tour_title" varchar(255) null, "receipt" uuid not null, "request_key" uuid not null, "fingerprint" varchar(64) null, "locale" text check ("locale" in ('fa', 'en')) not null, "contact_name" varchar(100) null, "phone" varchar(32) null, "message" text null, "consent_at" timestamptz not null, "status" text check ("status" in ('pending', 'accepted', 'rejected')) not null default 'pending', "reject_reason" text check ("reject_reason" in ('spam', 'duplicate', 'not_actionable', 'other')) null, "reject_note" text null, "decided_at" timestamptz null, "decided_by_id" int null, "lead_id" int null, "erased_at" timestamptz null);`);
    this.addSql(`alter table "traveler_request_entity" add constraint "traveler_request_entity_receipt_unique" unique ("receipt");`);
    this.addSql(`alter table "traveler_request_entity" add constraint "traveler_request_entity_request_key_unique" unique ("request_key");`);
    this.addSql(`alter table "traveler_request_entity" add constraint "traveler_request_entity_lead_id_unique" unique ("lead_id");`);
    this.addSql(`create index "traveler_request_entity_agency_id_status_created_at_index" on "traveler_request_entity" ("agency_id", "status", "created_at");`);

    this.addSql(`create table "traveler_request_transition_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "request_id" int not null, "agency_id" int not null, "kind" text check ("kind" in ('received', 'accepted', 'rejected', 'restored')) not null, "actor_id" int null, "reason" text check ("reason" in ('spam', 'duplicate', 'not_actionable', 'other')) null);`);
    this.addSql(`create index "traveler_request_transition_entity_request_id_index" on "traveler_request_transition_entity" ("request_id");`);
    this.addSql(`create index "traveler_request_transition_entity_agency_id_created_at_index" on "traveler_request_transition_entity" ("agency_id", "created_at");`);

    this.addSql(`alter table "traveler_request_entity" add constraint "traveler_request_entity_agency_id_foreign" foreign key ("agency_id") references "agency_entity" ("id") on update cascade;`);
    this.addSql(`alter table "traveler_request_entity" add constraint "traveler_request_entity_tour_id_foreign" foreign key ("tour_id") references "tour_entity" ("id") on update cascade on delete set null;`);
    this.addSql(`alter table "traveler_request_entity" add constraint "traveler_request_entity_decided_by_id_foreign" foreign key ("decided_by_id") references "user_entity" ("id") on update cascade on delete set null;`);
    this.addSql(`alter table "traveler_request_entity" add constraint "traveler_request_entity_lead_id_foreign" foreign key ("lead_id") references "lead_entity" ("id") on update cascade on delete set null;`);

    this.addSql(`alter table "traveler_request_transition_entity" add constraint "traveler_request_transition_entity_request_id_foreign" foreign key ("request_id") references "traveler_request_entity" ("id") on update cascade;`);
    this.addSql(`alter table "traveler_request_transition_entity" add constraint "traveler_request_transition_entity_agency_id_foreign" foreign key ("agency_id") references "agency_entity" ("id") on update cascade;`);
    this.addSql(`alter table "traveler_request_transition_entity" add constraint "traveler_request_transition_entity_actor_id_foreign" foreign key ("actor_id") references "user_entity" ("id") on update cascade on delete set null;`);
  }

  async down() {
    this.addSql(`alter table "traveler_request_transition_entity" drop constraint "traveler_request_transition_entity_request_id_foreign";`);

    this.addSql(`drop table if exists "traveler_request_entity" cascade;`);

    this.addSql(`drop table if exists "traveler_request_transition_entity" cascade;`);

    this.addSql(`update "notification_entity" set "event" = null where "event" = 'traveler_request_received';`);
    this.addSql(`alter table "notification_entity" drop constraint if exists "notification_entity_event_check";`);
    this.addSql(`alter table "notification_entity" add constraint "notification_entity_event_check" check("event" in ('agency_invitation', 'agency_ownership_transferred', 'scheduled_post_failed', 'agency_activated', 'agency_suspended', 'website_review_decided', 'tours_imported', 'lead_assigned', 'crawl_source_overdue'));`);

    this.addSql(`update "lead_entity" set "capture_method" = 'manual' where "capture_method" = 'traveler_request';`);
    this.addSql(`alter table "lead_entity" drop constraint if exists "lead_entity_capture_method_check";`);
    this.addSql(`alter table "lead_entity" add constraint "lead_entity_capture_method_check" check("capture_method" in ('manual'));`);
  }

}
exports.Migration20261111065758 = Migration20261111065758;
