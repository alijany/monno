'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20261204114411 extends Migration {

  async up() {
    this.addSql(`create table "namad_import_runs" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "status" varchar(255) not null, "snapshot" jsonb not null, "rows" jsonb not null, "attempt" int not null default 0, "requested_by" int null, "started_at" timestamptz null, "finished_at" timestamptz null, "failure" varchar(255) null);`);
    this.addSql(`create index "namad_import_runs_status_index" on "namad_import_runs" ("status");`);

    this.addSql(`create table "namad_locality_mappings" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "scope_key" varchar(64) not null, "city_id" int null, "scope" jsonb not null, "evidence" text not null, "reviewed_by" int null);`);
    this.addSql(`alter table "namad_locality_mappings" add constraint "namad_locality_mappings_scope_key_unique" unique ("scope_key");`);

    this.addSql(`alter table "namad_locality_mappings" add constraint "namad_locality_mappings_city_id_foreign" foreign key ("city_id") references "location_cities" ("id") on update cascade on delete set null;`);
  }

  async down() {
    this.addSql(`drop table if exists "namad_import_runs" cascade;`);

    this.addSql(`drop table if exists "namad_locality_mappings" cascade;`);
  }

}
exports.Migration20261204114411 = Migration20261204114411;
