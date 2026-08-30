'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20260830055400 extends Migration {

  async up() {
    this.addSql(`create table "tour_change_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "job_id" int not null, "tour_id" int not null, "kind" text check ("kind" in ('created', 'updated', 'missing_once', 'removed', 'reactivated')) not null);`);
    this.addSql(`create index "tour_change_entity_tour_id_created_at_index" on "tour_change_entity" ("tour_id", "created_at");`);
    this.addSql(`create index "tour_change_entity_job_id_created_at_index" on "tour_change_entity" ("job_id", "created_at");`);
    this.addSql(`alter table "tour_change_entity" add constraint "tour_change_entity_job_id_tour_id_kind_unique" unique ("job_id", "tour_id", "kind");`);

    this.addSql(`alter table "tour_change_entity" add constraint "tour_change_entity_job_id_foreign" foreign key ("job_id") references "crawl_job_entity" ("id") on update cascade on delete cascade;`);
    this.addSql(`alter table "tour_change_entity" add constraint "tour_change_entity_tour_id_foreign" foreign key ("tour_id") references "tour_entity" ("id") on update cascade on delete cascade;`);
  }

  async down() {
    this.addSql(`drop table if exists "tour_change_entity" cascade;`);
  }

}
exports.Migration20260830055400 = Migration20260830055400;
