'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20261204081500 extends Migration {

  async up() {
    this.addSql(`create table "location_searches" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "normalized_query" text not null, "results" text[] not null default '{}', "outcome" text check ("outcome" in ('picked', 'typed', 'cleared')) not null, "picked_index" int null, "locale" text not null);`);
    this.addSql(`create index "location_searches_created_at_index" on "location_searches" ("created_at");`);
  }

  async down() {
    this.addSql(`drop table if exists "location_searches" cascade;`);
  }

}
exports.Migration20261204081500 = Migration20261204081500;
