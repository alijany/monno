'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20261111052959 extends Migration {

  async up() {
    this.addSql(`alter table "lead_entity" drop constraint if exists "lead_entity_last_activity_kind_check";`);

    this.addSql(`alter table "lead_activity_entity" drop constraint if exists "lead_activity_entity_kind_check";`);

    this.addSql(`alter table "lead_entity" add column "status" text check ("status" in ('open', 'closed')) not null default 'open', add column "closed_at" timestamptz null, add column "outcome_label" varchar(80) null, add column "outcome_note" text null, add column "next_action_id" uuid null, add column "next_action_text" varchar(300) null, add column "next_action_due_at" timestamptz null, add column "next_action_all_day" boolean not null default false;`);
    this.addSql(`alter table "lead_entity" add constraint "lead_entity_last_activity_kind_check" check("last_activity_kind" in ('created', 'information_changed', 'response_recorded', 'owner_changed', 'next_action_set', 'next_action_changed', 'next_action_completed', 'next_action_cleared', 'next_action_cancelled', 'closed', 'reopened', 'outcome_corrected'));`);
    this.addSql(`create index "lead_entity_next_action_due_at_index" on "lead_entity" ("next_action_due_at");`);

    this.addSql(`alter table "lead_activity_entity" add constraint "lead_activity_entity_kind_check" check("kind" in ('created', 'information_changed', 'response_recorded', 'owner_changed', 'next_action_set', 'next_action_changed', 'next_action_completed', 'next_action_cleared', 'next_action_cancelled', 'closed', 'reopened', 'outcome_corrected'));`);
    this.addSql(`alter table "notification_entity" drop constraint if exists "notification_entity_event_check";`);
    this.addSql(`alter table "notification_entity" add constraint "notification_entity_event_check" check("event" in ('agency_invitation', 'agency_ownership_transferred', 'scheduled_post_failed', 'agency_activated', 'agency_suspended', 'website_review_decided', 'tours_imported', 'lead_assigned', 'crawl_source_overdue'));`);
  }

  async down() {
    this.addSql(`update "notification_entity" set "event" = null where "event" = 'lead_assigned';`);
    this.addSql(`alter table "notification_entity" drop constraint if exists "notification_entity_event_check";`);
    this.addSql(`alter table "notification_entity" add constraint "notification_entity_event_check" check("event" in ('agency_invitation', 'agency_ownership_transferred', 'scheduled_post_failed', 'agency_activated', 'agency_suspended', 'website_review_decided', 'tours_imported', 'crawl_source_overdue'));`);
    this.addSql(`alter table "lead_activity_entity" drop constraint if exists "lead_activity_entity_kind_check";`);

    this.addSql(`alter table "lead_entity" drop constraint if exists "lead_entity_last_activity_kind_check";`);

    this.addSql(`alter table "lead_activity_entity" add constraint "lead_activity_entity_kind_check" check("kind" in ('created', 'information_changed', 'response_recorded', 'owner_changed'));`);

    this.addSql(`drop index "lead_entity_next_action_due_at_index";`);
    this.addSql(`alter table "lead_entity" drop column "status", drop column "closed_at", drop column "outcome_label", drop column "outcome_note", drop column "next_action_id", drop column "next_action_text", drop column "next_action_due_at", drop column "next_action_all_day";`);

    this.addSql(`alter table "lead_entity" add constraint "lead_entity_last_activity_kind_check" check("last_activity_kind" in ('created', 'information_changed', 'response_recorded', 'owner_changed'));`);
  }

}
exports.Migration20261111052959 = Migration20261111052959;
