'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20261203133712 extends Migration {

  async up() {
    this.addSql(`create table "location_import_runs" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "trigger" text check ("trigger" in ('dashboard', 'cli')) not null, "requested_by_id" int null, "country_iso2" varchar(2) null, "status" text check ("status" in ('queued', 'running', 'succeeded', 'failed')) not null default 'queued', "stage" text check ("stage" in ('countries', 'provinces', 'cities', 'names', 'aliases')) null, "counts" jsonb not null, "failure" text check ("failure" in ('download_failed', 'unknown_country', 'interrupted', 'timed_out', 'dispatch_failed', 'error')) null, "lease_token" varchar(255) null, "lease_expires_at" timestamptz null, "started_at" timestamptz null, "finished_at" timestamptz null);`);
    this.addSql(`create unique index "location_import_runs_active_unique" on "location_import_runs" ((true)) where "status" in ('queued', 'running');`);

    this.addSql(`alter table "location_import_runs" add constraint "location_import_runs_requested_by_id_foreign" foreign key ("requested_by_id") references "user_entity" ("id") on update cascade on delete set null;`);

    this.addSql(`alter table "location_cities" add column "manual_key" uuid null, add column "overridden_fields" text[] not null default '{}';`);
    this.addSql(`alter table "location_cities" alter column "geoname_id" type int using ("geoname_id"::int);`);
    this.addSql(`alter table "location_cities" alter column "geoname_id" drop not null;`);
    this.addSql(`alter table "location_cities" add constraint "location_cities_manual_key_unique" unique ("manual_key");`);
    this.addSql(`alter table "location_cities" add constraint location_cities_identity_check check(num_nonnulls(geoname_id, manual_key) = 1);`);

    this.addSql(`alter table "location_aliases" add column "source" text check ("source" in ('geonames', 'canonical', 'operator')) not null default 'geonames';`);
    this.addSql(`create index "location_aliases_city_id_index" on "location_aliases" ("city_id");`);
    this.addSql(`create index "location_aliases_country_id_index" on "location_aliases" ("country_id");`);
  }

  async down() {
    this.addSql(`drop table if exists "location_import_runs" cascade;`);

    this.addSql(`drop index "location_aliases_city_id_index";`);
    this.addSql(`drop index "location_aliases_country_id_index";`);
    this.addSql(`alter table "location_aliases" drop column "source";`);

    this.addSql(`alter table "location_cities" drop constraint "location_cities_manual_key_unique";`);
    this.addSql(`alter table "location_cities" drop constraint location_cities_identity_check;`);
    this.addSql(`alter table "location_cities" drop column "manual_key", drop column "overridden_fields";`);

    this.addSql(`alter table "location_cities" alter column "geoname_id" type int4 using ("geoname_id"::int4);`);
    this.addSql(`alter table "location_cities" alter column "geoname_id" set not null;`);
  }

}
exports.Migration20261203133712 = Migration20261203133712;
