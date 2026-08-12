'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20260810041721 extends Migration {

  async up() {
    this.addSql(`alter table "tour_variant_entity" add column "capacity_confirmed_at" timestamptz null;`);
  }

  async down() {
    this.addSql(`alter table "tour_variant_entity" drop column "capacity_confirmed_at";`);
  }

}
exports.Migration20260810041721 = Migration20260810041721;
