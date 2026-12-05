'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20261205172034 extends Migration {

  async up() {
    this.addSql(`alter table "tour_entity" add column "price_add_on_amount" bigint null, add column "price_add_on_currency" varchar(3) null, add column "price_to_add_on_amount" bigint null;`);

    this.addSql(`alter table "tour_variant_entity" add column "price_add_on_amount" bigint null, add column "price_add_on_currency" varchar(3) null;`);
  }

  async down() {
    this.addSql(`alter table "tour_entity" drop column "price_add_on_amount", drop column "price_add_on_currency", drop column "price_to_add_on_amount";`);

    this.addSql(`alter table "tour_variant_entity" drop column "price_add_on_amount", drop column "price_add_on_currency";`);
  }

}
exports.Migration20261205172034 = Migration20261205172034;
