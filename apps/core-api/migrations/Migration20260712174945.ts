'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20260712174945 extends Migration {

  async up() {
    this.addSql(`create table "extraction_recipe_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "target_id" int not null, "version" int not null, "status" text check ("status" in ('draft', 'validating', 'active', 'rejected', 'retired')) not null default 'draft', "spec" jsonb not null, "engine_version" int not null default 1, "notes" varchar(255) null, "generation" jsonb null, "validation" jsonb null);`);
    this.addSql(`create index "extraction_recipe_entity_target_id_index" on "extraction_recipe_entity" ("target_id");`);
    this.addSql(`alter table "extraction_recipe_entity" add constraint "extraction_recipe_entity_target_id_version_unique" unique ("target_id", "version");`);

    this.addSql(`alter table "extraction_recipe_entity" add constraint "extraction_recipe_entity_target_id_foreign" foreign key ("target_id") references "crawl_target_entity" ("id") on update cascade;`);
  }

  async down() {
    this.addSql(`drop table if exists "extraction_recipe_entity" cascade;`);
  }

}
exports.Migration20260712174945 = Migration20260712174945;
