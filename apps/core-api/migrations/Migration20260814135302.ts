'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20260814135302 extends Migration {

  async up() {
    this.addSql(`alter table "agency_entity" add column "website_declined_at" timestamptz null;`);
  }

  async down() {
    this.addSql(`alter table "agency_entity" drop column "website_declined_at";`);
  }

}
exports.Migration20260814135302 = Migration20260814135302;
