'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20261127115558 extends Migration {

  async up() {
    this.addSql(`create table "partner_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "owner_id" int not null, "slug" varchar(30) not null, "display_name" varchar(80) not null, "bio" text null, "channels" jsonb not null, "audience_description" text not null, "status" text check ("status" in ('pending', 'approved', 'rejected', 'suspended')) not null default 'pending', "review_note" text null, "reviewed_by_id" int null, "reviewed_at" timestamptz null, "applied_at" timestamptz not null);`);
    this.addSql(`alter table "partner_entity" add constraint "partner_entity_owner_id_unique" unique ("owner_id");`);
    this.addSql(`alter table "partner_entity" add constraint "partner_entity_slug_unique" unique ("slug");`);
    this.addSql(`create index "partner_entity_status_index" on "partner_entity" ("status");`);

    this.addSql(`alter table "partner_entity" add constraint "partner_entity_owner_id_foreign" foreign key ("owner_id") references "user_entity" ("id") on update cascade;`);
    this.addSql(`alter table "partner_entity" add constraint "partner_entity_reviewed_by_id_foreign" foreign key ("reviewed_by_id") references "user_entity" ("id") on update cascade on delete set null;`);
  }

  async down() {
    this.addSql(`drop table if exists "partner_entity" cascade;`);
  }

}
exports.Migration20261127115558 = Migration20261127115558;
