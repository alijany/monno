'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20260819063311 extends Migration {

  async up() {
    this.addSql(`alter table "notification_entity" drop constraint if exists "notification_entity_event_check";`);

    this.addSql(`alter table "notification_entity" add constraint "notification_entity_event_check" check("event" in ('agency_invitation', 'agency_ownership_transferred', 'scheduled_post_failed', 'agency_activated', 'agency_suspended', 'website_review_decided', 'tours_imported'));`);
  }

  async down() {
    this.addSql(`alter table "notification_entity" drop constraint if exists "notification_entity_event_check";`);

    this.addSql(`alter table "notification_entity" add constraint "notification_entity_event_check" check("event" in ('agency_invitation', 'agency_ownership_transferred', 'scheduled_post_failed'));`);
  }

}
exports.Migration20260819063311 = Migration20260819063311;
