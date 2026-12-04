'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20261204145657 extends Migration {

  async up() {
    this.addSql(`create table "namad_downloads" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "status" varchar(255) not null default 'running', "filters" jsonb not null, "remaining" jsonb null, "failed_scopes" jsonb not null, "checked" int not null default 0, "found" int not null default 0, "requested_by" int not null);`);
    this.addSql(`create index "namad_downloads_status_index" on "namad_downloads" ("status");`);
  }

  async down() {
    this.addSql(`drop table if exists "namad_downloads" cascade;`);
  }

}
exports.Migration20261204145657 = Migration20261204145657;
