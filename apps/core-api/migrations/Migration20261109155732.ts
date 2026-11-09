'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20261109155732 extends Migration {

  async up() {
    this.addSql(`create table "agency_crawl_overdue_alert_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "target_id" int not null, "due_at" timestamptz not null, "recipient_id" int not null);`);
    this.addSql(`alter table "agency_crawl_overdue_alert_entity" add constraint "agency_crawl_overdue_alert_entity_target_id_due_a_b9bd4_unique" unique ("target_id", "due_at", "recipient_id");`);

    this.addSql(`alter table "agency_crawl_overdue_alert_entity" add constraint "agency_crawl_overdue_alert_entity_target_id_foreign" foreign key ("target_id") references "crawl_target_entity" ("id") on update cascade on delete cascade;`);
    this.addSql(`alter table "agency_crawl_overdue_alert_entity" add constraint "agency_crawl_overdue_alert_entity_recipient_id_foreign" foreign key ("recipient_id") references "user_entity" ("id") on update cascade on delete cascade;`);

    this.addSql(`alter table "notification_entity" drop constraint if exists "notification_entity_event_check";`);

    this.addSql(`alter table "crawl_target_entity" add column "coverage_verified_at" timestamptz null, add column "coverage_due_at" timestamptz null, add column "coverage_enrolled_at" timestamptz null;`);

    this.addSql(`alter table "notification_entity" add constraint "notification_entity_event_check" check("event" in ('agency_invitation', 'agency_ownership_transferred', 'scheduled_post_failed', 'agency_activated', 'agency_suspended', 'website_review_decided', 'tours_imported', 'crawl_source_overdue'));`);

    this.addSql(`alter table "tour_entity" add column "source_fresh_until" timestamptz null;`);
  }

  async down() {
    this.addSql(`drop table if exists "agency_crawl_overdue_alert_entity" cascade;`);

    this.addSql(`alter table "notification_entity" drop constraint if exists "notification_entity_event_check";`);

    this.addSql(`alter table "crawl_target_entity" drop column "coverage_verified_at", drop column "coverage_due_at", drop column "coverage_enrolled_at";`);

    this.addSql(`alter table "notification_entity" add constraint "notification_entity_event_check" check("event" in ('agency_invitation', 'agency_ownership_transferred', 'scheduled_post_failed', 'agency_activated', 'agency_suspended', 'website_review_decided', 'tours_imported'));`);

    this.addSql(`alter table "tour_entity" drop column "source_fresh_until";`);
  }

}
exports.Migration20261109155732 = Migration20261109155732;
