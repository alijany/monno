'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20260807044757 extends Migration {

  async up() {
    this.addSql(`create table "scheduled_post_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "agency_id" int not null, "account_id" int not null, "tour_id" int null, "asset_url" text not null, "asset_key" text not null, "caption" text null, "scheduled_at" timestamptz not null, "status" text check ("status" in ('draft', 'scheduled', 'publishing', 'published', 'failed', 'canceled')) not null default 'scheduled', "claimed_at" timestamptz null, "attempt_count" int not null default 0, "ig_container_id" varchar(255) null, "ig_media_id" varchar(255) null, "permalink" text null, "published_at" timestamptz null, "failure_reason" text check ("failure_reason" in ('no_connection', 'token_invalid', 'quota_exceeded', 'media_unreachable', 'container_failed', 'publish_rejected', 'interrupted', 'unknown')) null, "failure_detail" text null, "failed_at" timestamptz null);`);
    this.addSql(`create index "scheduled_post_entity_agency_id_index" on "scheduled_post_entity" ("agency_id");`);
    this.addSql(`create index "scheduled_post_entity_account_id_index" on "scheduled_post_entity" ("account_id");`);
    this.addSql(`create index "scheduled_post_entity_scheduled_at_index" on "scheduled_post_entity" ("scheduled_at");`);
    this.addSql(`create index "scheduled_post_entity_status_index" on "scheduled_post_entity" ("status");`);

    this.addSql(`create table "published_media_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "agency_id" int not null, "account_id" int not null, "ig_media_id" varchar(255) not null, "permalink" text null, "tour_id" int null, "scheduled_post_id" int null, "source" text check ("source" in ('planner', 'backfill', 'manual')) not null default 'planner', "caption" text null, "published_at" timestamptz not null, "insights" jsonb null, "insights_at" timestamptz null);`);
    this.addSql(`create index "published_media_entity_agency_id_index" on "published_media_entity" ("agency_id");`);
    this.addSql(`create index "published_media_entity_account_id_index" on "published_media_entity" ("account_id");`);
    this.addSql(`alter table "published_media_entity" add constraint "published_media_entity_ig_media_id_unique" unique ("ig_media_id");`);
    this.addSql(`create index "published_media_entity_tour_id_index" on "published_media_entity" ("tour_id");`);

    this.addSql(`alter table "scheduled_post_entity" add constraint "scheduled_post_entity_agency_id_foreign" foreign key ("agency_id") references "agency_entity" ("id") on update cascade;`);
    this.addSql(`alter table "scheduled_post_entity" add constraint "scheduled_post_entity_account_id_foreign" foreign key ("account_id") references "instagram_account_entity" ("id") on update cascade;`);
    this.addSql(`alter table "scheduled_post_entity" add constraint "scheduled_post_entity_tour_id_foreign" foreign key ("tour_id") references "tour_entity" ("id") on update cascade on delete set null;`);

    this.addSql(`alter table "published_media_entity" add constraint "published_media_entity_agency_id_foreign" foreign key ("agency_id") references "agency_entity" ("id") on update cascade;`);
    this.addSql(`alter table "published_media_entity" add constraint "published_media_entity_account_id_foreign" foreign key ("account_id") references "instagram_account_entity" ("id") on update cascade;`);
    this.addSql(`alter table "published_media_entity" add constraint "published_media_entity_tour_id_foreign" foreign key ("tour_id") references "tour_entity" ("id") on update cascade on delete set null;`);
    this.addSql(`alter table "published_media_entity" add constraint "published_media_entity_scheduled_post_id_foreign" foreign key ("scheduled_post_id") references "scheduled_post_entity" ("id") on update cascade on delete set null;`);
  }

  async down() {
    this.addSql(`alter table "published_media_entity" drop constraint "published_media_entity_scheduled_post_id_foreign";`);

    this.addSql(`drop table if exists "scheduled_post_entity" cascade;`);

    this.addSql(`drop table if exists "published_media_entity" cascade;`);
  }

}
exports.Migration20260807044757 = Migration20260807044757;
