'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20260827121537 extends Migration {

  async up() {
    this.addSql(`alter table "notification_entity" add column "recipient_email" varchar(255) null;`);
  }

  async down() {
    this.addSql(`alter table "notification_entity" drop column "recipient_email";`);
  }

}
exports.Migration20260827121537 = Migration20260827121537;
