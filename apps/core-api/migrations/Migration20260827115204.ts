'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20260827115204 extends Migration {

  async up() {
    this.addSql(`alter table "user_entity" add column "email" varchar(255) null, add column "email_verified_at" timestamptz null;`);
    this.addSql(`alter table "user_entity" add constraint "user_entity_email_unique" unique ("email");`);
  }

  async down() {
    this.addSql(`alter table "user_entity" drop constraint "user_entity_email_unique";`);
    this.addSql(`alter table "user_entity" drop column "email", drop column "email_verified_at";`);
  }

}
exports.Migration20260827115204 = Migration20260827115204;
