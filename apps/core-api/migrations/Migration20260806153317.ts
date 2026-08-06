'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20260806153317 extends Migration {

  async up() {
    this.addSql(`alter table "agency_entity" add column "status_reason" text null, add column "status_changed_at" timestamptz null, add column "status_changed_by_id" int null;`);
    this.addSql(`alter table "agency_entity" add constraint "agency_entity_status_changed_by_id_foreign" foreign key ("status_changed_by_id") references "user_entity" ("id") on update cascade on delete set null;`);
  }

  async down() {
    this.addSql(`alter table "agency_entity" drop constraint "agency_entity_status_changed_by_id_foreign";`);

    this.addSql(`alter table "agency_entity" drop column "status_reason", drop column "status_changed_at", drop column "status_changed_by_id";`);
  }

}
exports.Migration20260806153317 = Migration20260806153317;
