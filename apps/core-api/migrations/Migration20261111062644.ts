'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20261111062644 extends Migration {

  async up() {
    this.addSql(`create table "agency_feature_interest_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "agency_id" int not null, "feature" text check ("feature" in ('scheduled_publishing', 'manual_instagram_inbox', 'comment_to_dm')) not null, "interest" text check ("interest" in ('interested', 'withdrawn')) not null, "problem" text null, "workload" text null, "pilot" text check ("pilot" in ('unspecified', 'interested', 'not_now')) not null default 'unspecified', "created_by_id" int not null, "updated_by_id" int not null, "member_changed_at" timestamptz not null, "follow_up_status" text check ("follow_up_status" in ('new', 'contacted', 'closed')) not null default 'new', "admin_note" text null, "follow_up_changed_at" timestamptz null, "follow_up_changed_by_id" int null, "erased_at" timestamptz null);`);
    this.addSql(`create index "agency_feature_interest_entity_follow_up_status_index" on "agency_feature_interest_entity" ("follow_up_status");`);
    this.addSql(`alter table "agency_feature_interest_entity" add constraint "agency_feature_interest_entity_agency_id_feature_unique" unique ("agency_id", "feature");`);

    this.addSql(`alter table "agency_feature_interest_entity" add constraint "agency_feature_interest_entity_agency_id_foreign" foreign key ("agency_id") references "agency_entity" ("id") on update cascade;`);
    this.addSql(`alter table "agency_feature_interest_entity" add constraint "agency_feature_interest_entity_created_by_id_foreign" foreign key ("created_by_id") references "user_entity" ("id") on update cascade;`);
    this.addSql(`alter table "agency_feature_interest_entity" add constraint "agency_feature_interest_entity_updated_by_id_foreign" foreign key ("updated_by_id") references "user_entity" ("id") on update cascade;`);
    this.addSql(`alter table "agency_feature_interest_entity" add constraint "agency_feature_interest_entity_follow_up_changed_by_id_foreign" foreign key ("follow_up_changed_by_id") references "user_entity" ("id") on update cascade on delete set null;`);
  }

  async down() {
    this.addSql(`drop table if exists "agency_feature_interest_entity" cascade;`);
  }

}
exports.Migration20261111062644 = Migration20261111062644;
