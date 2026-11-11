'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20261111050609 extends Migration {

  async up() {
    this.addSql(`create table "lead_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "agency_id" int not null, "capture_method" text check ("capture_method" in ('manual')) not null, "title" varchar(160) null, "contact_name" varchar(120) null, "contact_details" varchar(300) null, "source_label" varchar(80) null, "notes" text null, "entries" jsonb not null, "owner_id" int null, "owner_decision_explicit" boolean not null default false, "last_activity_at" timestamptz not null, "last_activity_kind" text check ("last_activity_kind" in ('created', 'information_changed', 'response_recorded', 'owner_changed')) not null, "erased_at" timestamptz null);`);
    this.addSql(`create index "lead_entity_agency_id_last_activity_at_index" on "lead_entity" ("agency_id", "last_activity_at");`);

    this.addSql(`create table "lead_activity_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "agency_id" int not null, "lead_id" int not null, "actor_id" int not null, "kind" text check ("kind" in ('created', 'information_changed', 'response_recorded', 'owner_changed')) not null, "evidence" text check ("evidence" in ('staff_action', 'staff_reported')) not null, "request_key" varchar(255) null, "occurred_at" timestamptz null, "previous_owner_id" int null, "new_owner_id" int null, "details" jsonb null);`);
    this.addSql(`create index "lead_activity_entity_agency_id_index" on "lead_activity_entity" ("agency_id");`);
    this.addSql(`alter table "lead_activity_entity" add constraint "lead_activity_entity_request_key_unique" unique ("request_key");`);
    this.addSql(`create index "lead_activity_entity_lead_id_created_at_index" on "lead_activity_entity" ("lead_id", "created_at");`);

    this.addSql(`alter table "lead_entity" add constraint "lead_entity_agency_id_foreign" foreign key ("agency_id") references "agency_entity" ("id") on update cascade;`);
    this.addSql(`alter table "lead_entity" add constraint "lead_entity_owner_id_foreign" foreign key ("owner_id") references "user_entity" ("id") on update cascade on delete set null;`);

    this.addSql(`alter table "lead_activity_entity" add constraint "lead_activity_entity_agency_id_foreign" foreign key ("agency_id") references "agency_entity" ("id") on update cascade;`);
    this.addSql(`alter table "lead_activity_entity" add constraint "lead_activity_entity_lead_id_foreign" foreign key ("lead_id") references "lead_entity" ("id") on update cascade;`);
    this.addSql(`alter table "lead_activity_entity" add constraint "lead_activity_entity_actor_id_foreign" foreign key ("actor_id") references "user_entity" ("id") on update cascade;`);
    this.addSql(`alter table "lead_activity_entity" add constraint "lead_activity_entity_previous_owner_id_foreign" foreign key ("previous_owner_id") references "user_entity" ("id") on update cascade on delete set null;`);
    this.addSql(`alter table "lead_activity_entity" add constraint "lead_activity_entity_new_owner_id_foreign" foreign key ("new_owner_id") references "user_entity" ("id") on update cascade on delete set null;`);
  }

  async down() {
    this.addSql(`alter table "lead_activity_entity" drop constraint "lead_activity_entity_lead_id_foreign";`);

    this.addSql(`drop table if exists "lead_entity" cascade;`);

    this.addSql(`drop table if exists "lead_activity_entity" cascade;`);
  }

}
exports.Migration20261111050609 = Migration20261111050609;
