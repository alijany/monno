'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20261114042122 extends Migration {

  async up() {
    // The outbound proxy was removed, and `proxy_unavailable` with it. Remap
    // any row that still carries it before the narrower check is re-added.
    this.addSql(`update "scheduled_post_entity" set "failure_reason" = 'unknown' where "failure_reason" = 'proxy_unavailable';`);
    this.addSql(`alter table "scheduled_post_entity" drop constraint if exists "scheduled_post_entity_failure_reason_check";`);

    this.addSql(`alter table "scheduled_post_entity" add constraint "scheduled_post_entity_failure_reason_check" check("failure_reason" in ('feature_disabled', 'no_connection', 'token_invalid', 'quota_exceeded', 'media_unreachable', 'container_failed', 'publish_rejected', 'interrupted', 'agency_suspended', 'unknown'));`);
  }

  async down() {
    this.addSql(`alter table "scheduled_post_entity" drop constraint if exists "scheduled_post_entity_failure_reason_check";`);

    this.addSql(`alter table "scheduled_post_entity" add constraint "scheduled_post_entity_failure_reason_check" check("failure_reason" in ('feature_disabled', 'no_connection', 'token_invalid', 'quota_exceeded', 'media_unreachable', 'container_failed', 'publish_rejected', 'interrupted', 'proxy_unavailable', 'agency_suspended', 'unknown'));`);
  }

}
exports.Migration20261114042122 = Migration20261114042122;
