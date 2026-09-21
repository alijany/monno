'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20260921174952 extends Migration {

  async up() {
    this.addSql(`create table "conversation_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "agency_id" int not null, "account_id" int not null, "participant_id" varchar(255) not null, "latest_inbound_at" timestamptz null, "latest_business_sent_at" timestamptz null, "last_message_at" timestamptz null, "last_message_preview" text null, "last_message_direction" text check ("last_message_direction" in ('customer', 'business')) null, "last_message_kind" text check ("last_message_kind" in ('text', 'unsupported')) null, "source_media_id" int null, "source_ig_comment_id" varchar(255) null, "erased_at" timestamptz null);`);
    this.addSql(`create index "conversation_entity_agency_id_index" on "conversation_entity" ("agency_id");`);
    this.addSql(`create index "conversation_entity_account_id_index" on "conversation_entity" ("account_id");`);
    this.addSql(`create index "conversation_entity_latest_inbound_at_index" on "conversation_entity" ("latest_inbound_at");`);
    this.addSql(`create index "conversation_entity_last_message_at_index" on "conversation_entity" ("last_message_at");`);
    this.addSql(`alter table "conversation_entity" add constraint "conversation_entity_account_id_participant_id_unique" unique ("account_id", "participant_id");`);

    this.addSql(`create table "message_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "conversation_id" int not null, "agency_id" int not null, "account_id" int not null, "direction" text check ("direction" in ('customer', 'business')) not null, "kind" text check ("kind" in ('text', 'unsupported')) not null default 'text', "send_status" text check ("send_status" in ('received', 'pending', 'sent', 'failed', 'unknown')) not null, "platform_message_id" varchar(255) null, "request_key" varchar(255) null, "text" text null, "source_timestamp" timestamptz null, "sent_at" timestamptz null, "failure_detail" text null, "failure_retryable" boolean null, "erased_at" timestamptz null);`);
    this.addSql(`create index "message_entity_conversation_id_index" on "message_entity" ("conversation_id");`);
    this.addSql(`create index "message_entity_agency_id_index" on "message_entity" ("agency_id");`);
    this.addSql(`create index "message_entity_account_id_index" on "message_entity" ("account_id");`);
    this.addSql(`create index "message_entity_direction_index" on "message_entity" ("direction");`);
    this.addSql(`create index "message_entity_send_status_index" on "message_entity" ("send_status");`);
    this.addSql(`alter table "message_entity" add constraint "message_entity_platform_message_id_unique" unique ("platform_message_id");`);
    this.addSql(`alter table "message_entity" add constraint "message_entity_request_key_unique" unique ("request_key");`);

    this.addSql(`alter table "conversation_entity" add constraint "conversation_entity_agency_id_foreign" foreign key ("agency_id") references "agency_entity" ("id") on update cascade;`);
    this.addSql(`alter table "conversation_entity" add constraint "conversation_entity_account_id_foreign" foreign key ("account_id") references "instagram_account_entity" ("id") on update cascade;`);
    this.addSql(`alter table "conversation_entity" add constraint "conversation_entity_source_media_id_foreign" foreign key ("source_media_id") references "published_media_entity" ("id") on update cascade on delete set null;`);

    this.addSql(`alter table "message_entity" add constraint "message_entity_conversation_id_foreign" foreign key ("conversation_id") references "conversation_entity" ("id") on update cascade;`);
    this.addSql(`alter table "message_entity" add constraint "message_entity_agency_id_foreign" foreign key ("agency_id") references "agency_entity" ("id") on update cascade;`);
    this.addSql(`alter table "message_entity" add constraint "message_entity_account_id_foreign" foreign key ("account_id") references "instagram_account_entity" ("id") on update cascade;`);
  }

  async down() {
    this.addSql(`alter table "message_entity" drop constraint "message_entity_conversation_id_foreign";`);

    this.addSql(`drop table if exists "conversation_entity" cascade;`);

    this.addSql(`drop table if exists "message_entity" cascade;`);
  }

}
exports.Migration20260921174952 = Migration20260921174952;
