'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20261205172459 extends Migration {

  async up() {
    this.addSql(`alter table "tour_order_entity" add column "listed_price_amount" bigint null, add column "listed_price_currency" varchar(3) null, add column "listed_price_add_on_amount" bigint null, add column "listed_price_add_on_currency" varchar(3) null, add column "exchange_rates" jsonb null;`);
  }

  async down() {
    this.addSql(`alter table "tour_order_entity" drop column "listed_price_amount", drop column "listed_price_currency", drop column "listed_price_add_on_amount", drop column "listed_price_add_on_currency", drop column "exchange_rates";`);
  }

}
exports.Migration20261205172459 = Migration20261205172459;
