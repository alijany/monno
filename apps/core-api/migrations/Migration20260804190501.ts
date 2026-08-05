'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20260804190501 extends Migration {

  async up() {
    this.addSql(`alter table "agency_entity" add column "owner_id" int null;`);
    this.addSql(`alter table "agency_entity" add constraint "agency_entity_owner_id_foreign" foreign key ("owner_id") references "user_entity" ("id") on update cascade on delete set null;`);
    this.addSql(`create index "agency_entity_owner_id_index" on "agency_entity" ("owner_id");`);
  }

  async down() {
    this.addSql(`alter table "agency_entity" drop constraint "agency_entity_owner_id_foreign";`);

    this.addSql(`drop index "agency_entity_owner_id_index";`);
    this.addSql(`alter table "agency_entity" drop column "owner_id";`);
  }

}
exports.Migration20260804190501 = Migration20260804190501;
