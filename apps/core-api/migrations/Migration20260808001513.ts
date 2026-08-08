'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20260808001513 extends Migration {

  async up() {
    this.addSql(`create table "location_countries" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "geoname_id" int not null, "iso2" varchar(2) not null, "iso3" varchar(3) null, "name_en" varchar(255) not null, "name_fa" varchar(255) null, "continent" varchar(255) null, "capital" varchar(255) null);`);
    this.addSql(`alter table "location_countries" add constraint "location_countries_geoname_id_unique" unique ("geoname_id");`);
    this.addSql(`create index "location_countries_iso2_index" on "location_countries" ("iso2");`);
    this.addSql(`alter table "location_countries" add constraint "location_countries_iso2_unique" unique ("iso2");`);
    this.addSql(`create index "location_countries_name_fa_index" on "location_countries" ("name_fa");`);

    this.addSql(`create table "location_provinces" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "geoname_id" int not null, "country_id" int not null, "code" varchar(255) not null, "name_en" varchar(255) not null, "name_fa" varchar(255) null);`);
    this.addSql(`alter table "location_provinces" add constraint "location_provinces_geoname_id_unique" unique ("geoname_id");`);
    this.addSql(`create index "location_provinces_country_id_index" on "location_provinces" ("country_id");`);
    this.addSql(`create index "location_provinces_name_fa_index" on "location_provinces" ("name_fa");`);

    this.addSql(`create table "location_cities" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "geoname_id" int not null, "country_id" int not null, "province_id" int null, "name_en" varchar(255) not null, "name_fa" varchar(255) null, "latitude" real not null, "longitude" real not null, "population" int not null default 0, "timezone" varchar(255) null);`);
    this.addSql(`alter table "location_cities" add constraint "location_cities_geoname_id_unique" unique ("geoname_id");`);
    this.addSql(`create index "location_cities_country_id_index" on "location_cities" ("country_id");`);
    this.addSql(`create index "location_cities_name_en_index" on "location_cities" ("name_en");`);
    this.addSql(`create index "location_cities_name_fa_index" on "location_cities" ("name_fa");`);

    this.addSql(`alter table "location_provinces" add constraint "location_provinces_country_id_foreign" foreign key ("country_id") references "location_countries" ("id") on update cascade;`);

    this.addSql(`alter table "location_cities" add constraint "location_cities_country_id_foreign" foreign key ("country_id") references "location_countries" ("id") on update cascade;`);
    this.addSql(`alter table "location_cities" add constraint "location_cities_province_id_foreign" foreign key ("province_id") references "location_provinces" ("id") on update cascade on delete set null;`);
  }

  async down() {
    this.addSql(`alter table "location_provinces" drop constraint "location_provinces_country_id_foreign";`);

    this.addSql(`alter table "location_cities" drop constraint "location_cities_country_id_foreign";`);

    this.addSql(`alter table "location_cities" drop constraint "location_cities_province_id_foreign";`);

    this.addSql(`drop table if exists "location_countries" cascade;`);

    this.addSql(`drop table if exists "location_provinces" cascade;`);

    this.addSql(`drop table if exists "location_cities" cascade;`);
  }

}
exports.Migration20260808001513 = Migration20260808001513;
