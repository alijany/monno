'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20260818165114 extends Migration {

  async up() {
    this.addSql(`alter table "scheduled_post_entity" drop constraint if exists "scheduled_post_entity_failure_reason_check";`);

    this.addSql(`alter table "scheduled_post_entity" add constraint "scheduled_post_entity_failure_reason_check" check("failure_reason" in ('no_connection', 'token_invalid', 'quota_exceeded', 'media_unreachable', 'container_failed', 'publish_rejected', 'interrupted', 'agency_suspended', 'unknown'));`);
  }

  async down() {
    this.addSql(`alter table "scheduled_post_entity" drop constraint if exists "scheduled_post_entity_failure_reason_check";`);

    this.addSql(`alter table "scheduled_post_entity" add constraint "scheduled_post_entity_failure_reason_check" check("failure_reason" in ('no_connection', 'token_invalid', 'quota_exceeded', 'media_unreachable', 'container_failed', 'publish_rejected', 'interrupted', 'unknown'));`);
  }

}
exports.Migration20260818165114 = Migration20260818165114;
