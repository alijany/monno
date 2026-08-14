'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20260814051321 extends Migration {

  async up() {
    this.addSql(`create table "agency_inquiry_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "kind" text check ("kind" in ('demo', 'contact')) not null, "status" text check ("status" in ('new', 'contacted', 'closed')) not null default 'new', "agency_name" varchar(120) not null, "contact_name" varchar(100) not null, "phone" varchar(11) not null, "message" text null, "locale" text check ("locale" in ('fa', 'en')) not null, "admin_note" text null, "status_changed_at" timestamptz null, "status_changed_by_id" int null);`);
    this.addSql(`create index "agency_inquiry_entity_status_index" on "agency_inquiry_entity" ("status");`);

    this.addSql(`alter table "agency_inquiry_entity" add constraint "agency_inquiry_entity_status_changed_by_id_foreign" foreign key ("status_changed_by_id") references "user_entity" ("id") on update cascade on delete set null;`);
  }

  async down() {
    this.addSql(`drop table if exists "agency_inquiry_entity" cascade;`);
  }

}
exports.Migration20260814051321 = Migration20260814051321;
