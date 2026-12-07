'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20261207173049 extends Migration {

  async up() {
    this.addSql(`create table "tour_departure_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "tour_id" int not null, "departure_date" timestamptz not null, "return_date" timestamptz null, "departure_date_raw" varchar(255) null, "return_date_raw" varchar(255) null, "price_amount" bigint null, "price_currency" varchar(3) null, "price_add_on_amount" bigint null, "price_add_on_currency" varchar(3) null, "capacity_status" text check ("capacity_status" in ('available', 'filled', 'unknown')) not null default 'unknown', "source_status" text check ("source_status" in ('active', 'candidate_removed', 'removed')) not null default 'active', "sort_order" int null);`);
    this.addSql(`alter table "tour_departure_entity" add constraint "tour_departure_entity_tour_id_departure_date_unique" unique ("tour_id", "departure_date");`);

    this.addSql(`alter table "tour_departure_entity" add constraint "tour_departure_entity_tour_id_foreign" foreign key ("tour_id") references "tour_entity" ("id") on update cascade on delete cascade;`);
  }

  async down() {
    this.addSql(`drop table if exists "tour_departure_entity" cascade;`);
  }

}
exports.Migration20261207173049 = Migration20261207173049;
