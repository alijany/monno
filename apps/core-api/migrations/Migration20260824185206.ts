'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20260824185206 extends Migration {

  async up() {
    this.addSql(`alter table "user_entity" add column "locale" varchar(255) null;`);
  }

  async down() {
    this.addSql(`alter table "user_entity" drop column "locale";`);
  }

}
exports.Migration20260824185206 = Migration20260824185206;
