'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20260713180531 extends Migration {

  async up() {
    this.addSql(`create table "tour_variant_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "tour_id" int not null, "variant_key" varchar(255) not null, "hotel_name" varchar(255) null, "hotel_stars" int null, "room_basis" varchar(255) null, "flight_type" varchar(255) null, "price_amount" bigint null, "price_currency" varchar(255) not null default 'IRT', "price_basis" text check ("price_basis" in ('per_person', 'per_room', 'total', 'unknown')) not null default 'unknown', "capacity_status" text check ("capacity_status" in ('available', 'filled', 'unknown')) not null default 'unknown', "sort_order" int null, "fingerprint" varchar(255) null, "source_seen_at" timestamptz not null, "source_status" text check ("source_status" in ('active', 'candidate_removed', 'removed')) not null default 'active', "raw" jsonb null);`);
    this.addSql(`create index "tour_variant_entity_variant_key_index" on "tour_variant_entity" ("variant_key");`);
    this.addSql(`create index "tour_variant_entity_fingerprint_index" on "tour_variant_entity" ("fingerprint");`);
    this.addSql(`alter table "tour_variant_entity" add constraint "tour_variant_entity_tour_id_variant_key_unique" unique ("tour_id", "variant_key");`);

    this.addSql(`alter table "tour_variant_entity" add constraint "tour_variant_entity_tour_id_foreign" foreign key ("tour_id") references "tour_entity" ("id") on update cascade on delete cascade;`);

    this.addSql(`alter table "tour_entity" add column "price_to_amount" bigint null;`);
  }

  async down() {
    this.addSql(`drop table if exists "tour_variant_entity" cascade;`);

    this.addSql(`alter table "tour_entity" drop column "price_to_amount";`);
  }

}
exports.Migration20260713180531 = Migration20260713180531;
