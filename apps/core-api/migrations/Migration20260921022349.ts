'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20260921022349 extends Migration {

  async up() {
    this.addSql(`create table "engagement_comment_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "agency_id" int not null, "account_id" int not null, "published_media_id" int not null, "ig_media_id" varchar(255) not null, "ig_comment_id" varchar(255) null, "parent_ig_comment_id" varchar(255) null, "request_key" varchar(255) null, "direction" text check ("direction" in ('customer', 'business')) not null, "send_status" text check ("send_status" in ('received', 'pending', 'sent', 'failed', 'unknown')) not null, "author_id" varchar(255) null, "author_username" varchar(255) null, "text" text null, "commented_at" timestamptz null, "sent_at" timestamptz null, "failure_detail" text null, "failure_retryable" boolean null, "deleted_at" timestamptz null, "erased_at" timestamptz null);`);
    this.addSql(`create index "engagement_comment_entity_agency_id_index" on "engagement_comment_entity" ("agency_id");`);
    this.addSql(`create index "engagement_comment_entity_account_id_index" on "engagement_comment_entity" ("account_id");`);
    this.addSql(`create index "engagement_comment_entity_published_media_id_index" on "engagement_comment_entity" ("published_media_id");`);
    this.addSql(`create index "engagement_comment_entity_ig_media_id_index" on "engagement_comment_entity" ("ig_media_id");`);
    this.addSql(`alter table "engagement_comment_entity" add constraint "engagement_comment_entity_ig_comment_id_unique" unique ("ig_comment_id");`);
    this.addSql(`create index "engagement_comment_entity_parent_ig_comment_id_index" on "engagement_comment_entity" ("parent_ig_comment_id");`);
    this.addSql(`alter table "engagement_comment_entity" add constraint "engagement_comment_entity_request_key_unique" unique ("request_key");`);
    this.addSql(`create index "engagement_comment_entity_direction_index" on "engagement_comment_entity" ("direction");`);
    this.addSql(`create index "engagement_comment_entity_send_status_index" on "engagement_comment_entity" ("send_status");`);
    this.addSql(`create index "engagement_comment_entity_commented_at_index" on "engagement_comment_entity" ("commented_at");`);

    this.addSql(`alter table "engagement_comment_entity" add constraint "engagement_comment_entity_agency_id_foreign" foreign key ("agency_id") references "agency_entity" ("id") on update cascade;`);
    this.addSql(`alter table "engagement_comment_entity" add constraint "engagement_comment_entity_account_id_foreign" foreign key ("account_id") references "instagram_account_entity" ("id") on update cascade;`);
    this.addSql(`alter table "engagement_comment_entity" add constraint "engagement_comment_entity_published_media_id_foreign" foreign key ("published_media_id") references "published_media_entity" ("id") on update cascade;`);

    this.addSql(`alter table "comment_auto_reply_entity" drop constraint if exists "comment_auto_reply_entity_status_check";`);

    this.addSql(`alter table "comment_auto_reply_entity" add column "message_text" text null, add column "recipient_id" varchar(255) null, add column "message_id" varchar(255) null, add column "erased_at" timestamptz null;`);
    this.addSql(`alter table "comment_auto_reply_entity" add constraint "comment_auto_reply_entity_status_check" check("status" in ('pending', 'sent', 'failed', 'unknown'));`);
  }

  async down() {
    this.addSql(`drop table if exists "engagement_comment_entity" cascade;`);

    this.addSql(`alter table "comment_auto_reply_entity" drop constraint if exists "comment_auto_reply_entity_status_check";`);

    this.addSql(`alter table "comment_auto_reply_entity" drop column "message_text", drop column "recipient_id", drop column "message_id", drop column "erased_at";`);

    this.addSql(`alter table "comment_auto_reply_entity" add constraint "comment_auto_reply_entity_status_check" check("status" in ('pending', 'sent', 'failed'));`);
  }

}
exports.Migration20260921022349 = Migration20260921022349;
