'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20261204100626 extends Migration {

  async up() {
    this.addSql(`create table "hotels" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "status" text check ("status" in ('approved', 'pending', 'linked')) not null default 'approved', "origin" text check ("origin" in ('manual', 'agency')) not null, "admin_fields" text[] not null default '{}', "proposed_by_id" int null, "linked_to_id" int null, "city_id" int not null, "name" varchar(255) not null, "name_fa" varchar(255) null, "name_en" varchar(255) null, "address" text null, "website" varchar(255) null, "stars" smallint null, "latitude" double precision null, "longitude" double precision null, constraint hotels_linked_to_check check ((status = 'linked') = (linked_to_id IS NOT NULL)), constraint hotels_stars_check check (stars IS NULL OR (stars >= 1 AND stars <= 5)), constraint hotels_location_pair_check check ((latitude IS NULL) = (longitude IS NULL)));`);
    this.addSql(`create index "hotels_proposed_by_id_index" on "hotels" ("proposed_by_id");`);
    this.addSql(`create index "hotels_city_id_index" on "hotels" ("city_id");`);

    this.addSql(`create table "hotel_aliases" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "hotel_id" int not null, "normalized_name" varchar(255) not null, "name" varchar(255) not null, "language" varchar(8) not null, "source" text check ("source" in ('name', 'reviewed')) not null);`);
    this.addSql(`create index "hotel_aliases_hotel_id_index" on "hotel_aliases" ("hotel_id");`);
    this.addSql(`create index "hotel_aliases_normalized_name_index" on "hotel_aliases" ("normalized_name");`);

    this.addSql(`alter table "hotels" add constraint "hotels_proposed_by_id_foreign" foreign key ("proposed_by_id") references "agency_entity" ("id") on update cascade on delete set null;`);
    this.addSql(`alter table "hotels" add constraint "hotels_linked_to_id_foreign" foreign key ("linked_to_id") references "hotels" ("id") on update cascade on delete set null;`);
    this.addSql(`alter table "hotels" add constraint "hotels_city_id_foreign" foreign key ("city_id") references "location_cities" ("id") on update cascade;`);

    this.addSql(`alter table "hotel_aliases" add constraint "hotel_aliases_hotel_id_foreign" foreign key ("hotel_id") references "hotels" ("id") on update cascade on delete cascade;`);

    this.addSql(`alter table "tour_variant_entity" add column "hotel_id" int null;`);
    this.addSql(`alter table "tour_variant_entity" add constraint "tour_variant_entity_hotel_id_foreign" foreign key ("hotel_id") references "hotels" ("id") on update cascade on delete set null;`);
    this.addSql(`create index "tour_variant_entity_hotel_id_index" on "tour_variant_entity" ("hotel_id");`);
  }

  async down() {
    this.addSql(`alter table "tour_variant_entity" drop constraint "tour_variant_entity_hotel_id_foreign";`);
    this.addSql(`drop index "tour_variant_entity_hotel_id_index";`);
    this.addSql(`alter table "tour_variant_entity" drop column "hotel_id";`);

    this.addSql(`alter table "hotel_aliases" drop constraint "hotel_aliases_hotel_id_foreign";`);
    this.addSql(`alter table "hotels" drop constraint "hotels_linked_to_id_foreign";`);

    this.addSql(`drop table if exists "hotels" cascade;`);

    this.addSql(`drop table if exists "hotel_aliases" cascade;`);
  }

}
exports.Migration20261204100626 = Migration20261204100626;
