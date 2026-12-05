'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20261205171821 extends Migration {

  async up() {
    this.addSql(`create table "exchange_rate_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "currency" varchar(3) not null, "toman_rate" numeric(20,6) not null, "source" varchar(32) not null, "observed_at" timestamptz not null, "checked_at" timestamptz not null);`);
    this.addSql(`create index "exchange_rate_entity_checked_at_index" on "exchange_rate_entity" ("checked_at");`);
    this.addSql(`create index "exchange_rate_entity_currency_observed_at_index" on "exchange_rate_entity" ("currency", "observed_at");`);
    this.addSql(`alter table "exchange_rate_entity" add constraint "exchange_rate_entity_currency_observed_at_unique" unique ("currency", "observed_at");`);
  }

  async down() {
    this.addSql(`drop table if exists "exchange_rate_entity" cascade;`);
  }

}
exports.Migration20261205171821 = Migration20261205171821;
