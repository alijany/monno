'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20260804191308 extends Migration {

  async up() {
    this.addSql(`create table "instagram_account_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "agency_id" int not null, "channel_id" int null, "ig_user_id" varchar(255) not null, "app_scoped_id" varchar(255) null, "username" varchar(255) not null, "account_type" varchar(255) null, "access_token_encrypted" text null, "token_expires_at" timestamptz null, "scopes" text[] null, "status" text check ("status" in ('connected', 'expired', 'revoked')) not null default 'connected', "connected_at" timestamptz null, "disconnected_at" timestamptz null);`);
    this.addSql(`create index "instagram_account_entity_agency_id_index" on "instagram_account_entity" ("agency_id");`);
    this.addSql(`alter table "instagram_account_entity" add constraint "instagram_account_entity_ig_user_id_unique" unique ("ig_user_id");`);

    this.addSql(`alter table "instagram_account_entity" add constraint "instagram_account_entity_agency_id_foreign" foreign key ("agency_id") references "agency_entity" ("id") on update cascade;`);
    this.addSql(`alter table "instagram_account_entity" add constraint "instagram_account_entity_channel_id_foreign" foreign key ("channel_id") references "agency_channel_entity" ("id") on update cascade on delete set null;`);
  }

  async down() {
    this.addSql(`drop table if exists "instagram_account_entity" cascade;`);
  }

}
exports.Migration20260804191308 = Migration20260804191308;
