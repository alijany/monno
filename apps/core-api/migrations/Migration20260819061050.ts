'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20260819061050 extends Migration {

  async up() {
    this.addSql(`alter table "notification_entity" add column "event" text check ("event" in ('agency_invitation', 'agency_ownership_transferred', 'scheduled_post_failed')) null;`);
  }

  async down() {
    this.addSql(`alter table "notification_entity" drop column "event";`);
  }

}
exports.Migration20260819061050 = Migration20260819061050;
