'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20260808035621 extends Migration {

  async up() {
    this.addSql(`alter table "tour_entity" add column "destination_city_id" int null, add column "destination_country_id" int null, add column "origin_city_id" int null, add column "destination_resolution" text check ("destination_resolution" in ('pending', 'resolved', 'ambiguous', 'unmatched')) not null default 'pending', add column "destination_resolution_candidates" jsonb null;`);
    this.addSql(`alter table "tour_entity" add constraint "tour_entity_destination_city_id_foreign" foreign key ("destination_city_id") references "location_cities" ("id") on update cascade on delete set null;`);
    this.addSql(`alter table "tour_entity" add constraint "tour_entity_destination_country_id_foreign" foreign key ("destination_country_id") references "location_countries" ("id") on update cascade on delete set null;`);
    this.addSql(`alter table "tour_entity" add constraint "tour_entity_origin_city_id_foreign" foreign key ("origin_city_id") references "location_cities" ("id") on update cascade on delete set null;`);
    this.addSql(`create index "tour_entity_destination_city_id_index" on "tour_entity" ("destination_city_id");`);
    this.addSql(`create index "tour_entity_destination_country_id_index" on "tour_entity" ("destination_country_id");`);
  }

  async down() {
    this.addSql(`alter table "tour_entity" drop constraint "tour_entity_destination_city_id_foreign";`);
    this.addSql(`alter table "tour_entity" drop constraint "tour_entity_destination_country_id_foreign";`);
    this.addSql(`alter table "tour_entity" drop constraint "tour_entity_origin_city_id_foreign";`);

    this.addSql(`drop index "tour_entity_destination_city_id_index";`);
    this.addSql(`drop index "tour_entity_destination_country_id_index";`);
    this.addSql(`alter table "tour_entity" drop column "destination_city_id", drop column "destination_country_id", drop column "origin_city_id", drop column "destination_resolution", drop column "destination_resolution_candidates";`);
  }

}
exports.Migration20260808035621 = Migration20260808035621;
