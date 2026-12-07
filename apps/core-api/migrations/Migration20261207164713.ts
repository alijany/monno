'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20261207164713 extends Migration {

  async up() {
    this.addSql(`alter table "agency_entity" add column "default_price_basis" text check ("default_price_basis" in ('per_person', 'per_room', 'total', 'unknown')) not null default 'per_person', add column "instant_checkout" boolean not null default true;`);
  }

  async down() {
    this.addSql(`alter table "agency_entity" drop column "default_price_basis", drop column "instant_checkout";`);
  }

}
exports.Migration20261207164713 = Migration20261207164713;
