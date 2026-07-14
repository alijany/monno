'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20260714173325 extends Migration {

  async up() {
    this.addSql(`create table "site_sample_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "target_id" int not null, "url" varchar(255) not null, "page_type" varchar(255) not null, "snapshot_ref" varchar(255) null, "labeled_extraction" jsonb not null, "labeled_at" timestamptz not null, "model" varchar(255) null, "recipe_version" int null);`);
    this.addSql(`create index "site_sample_entity_target_id_index" on "site_sample_entity" ("target_id");`);
    this.addSql(`alter table "site_sample_entity" add constraint "site_sample_entity_target_id_url_unique" unique ("target_id", "url");`);

    this.addSql(`alter table "site_sample_entity" add constraint "site_sample_entity_target_id_foreign" foreign key ("target_id") references "crawl_target_entity" ("id") on update cascade;`);

    this.addSql(`alter table "ai_usage_entity" drop constraint if exists "ai_usage_entity_type_check";`);

    this.addSql(`alter table "ai_usage_entity" add constraint "ai_usage_entity_type_check" check("type" in ('chat', 'task', 'validation'));`);
  }

  async down() {
    this.addSql(`drop table if exists "site_sample_entity" cascade;`);

    this.addSql(`alter table "ai_usage_entity" drop constraint if exists "ai_usage_entity_type_check";`);

    this.addSql(`alter table "ai_usage_entity" add constraint "ai_usage_entity_type_check" check("type" in ('chat', 'task'));`);
  }

}
exports.Migration20260714173325 = Migration20260714173325;
