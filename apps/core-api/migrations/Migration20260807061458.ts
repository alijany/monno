'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20260807061458 extends Migration {

  async up() {
    this.addSql(`create table "comment_auto_reply_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "agency_id" int not null, "account_id" int not null, "scheduled_post_id" int not null, "ig_comment_id" varchar(255) not null, "ig_media_id" varchar(255) not null, "commenter_id" varchar(255) null, "commenter_username" varchar(255) null, "status" text check ("status" in ('pending', 'sent', 'failed')) not null default 'pending', "sent_at" timestamptz null, "failure_detail" text null);`);
    this.addSql(`create index "comment_auto_reply_entity_agency_id_index" on "comment_auto_reply_entity" ("agency_id");`);
    this.addSql(`create index "comment_auto_reply_entity_account_id_index" on "comment_auto_reply_entity" ("account_id");`);
    this.addSql(`create index "comment_auto_reply_entity_scheduled_post_id_index" on "comment_auto_reply_entity" ("scheduled_post_id");`);
    this.addSql(`alter table "comment_auto_reply_entity" add constraint "comment_auto_reply_entity_ig_comment_id_unique" unique ("ig_comment_id");`);
    this.addSql(`create index "comment_auto_reply_entity_status_index" on "comment_auto_reply_entity" ("status");`);

    this.addSql(`alter table "comment_auto_reply_entity" add constraint "comment_auto_reply_entity_agency_id_foreign" foreign key ("agency_id") references "agency_entity" ("id") on update cascade;`);
    this.addSql(`alter table "comment_auto_reply_entity" add constraint "comment_auto_reply_entity_account_id_foreign" foreign key ("account_id") references "instagram_account_entity" ("id") on update cascade;`);
    this.addSql(`alter table "comment_auto_reply_entity" add constraint "comment_auto_reply_entity_scheduled_post_id_foreign" foreign key ("scheduled_post_id") references "scheduled_post_entity" ("id") on update cascade;`);

    this.addSql(`alter table "scheduled_post_entity" add column "auto_reply_enabled" boolean not null default false, add column "auto_reply_keyword" text null, add column "auto_reply_message" text null;`);
    this.addSql(`create index "scheduled_post_entity_ig_media_id_index" on "scheduled_post_entity" ("ig_media_id");`);
  }

  async down() {
    this.addSql(`drop table if exists "comment_auto_reply_entity" cascade;`);

    this.addSql(`drop index "scheduled_post_entity_ig_media_id_index";`);
    this.addSql(`alter table "scheduled_post_entity" drop column "auto_reply_enabled", drop column "auto_reply_keyword", drop column "auto_reply_message";`);
  }

}
exports.Migration20260807061458 = Migration20260807061458;
