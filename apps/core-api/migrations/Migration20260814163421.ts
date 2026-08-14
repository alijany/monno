'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20260814163421 extends Migration {

  async up() {
    this.addSql(`alter table "roles_entity" add column "agency_id" int null;`);
    this.addSql(`alter table "roles_entity" add constraint "roles_entity_agency_id_foreign" foreign key ("agency_id") references "agency_entity" ("id") on update cascade on delete set null;`);
    this.addSql(`create index "roles_entity_agency_id_index" on "roles_entity" ("agency_id");`);
    this.addSql(`alter table "roles_entity" add constraint "roles_entity_user_id_agency_id_unique" unique ("user_id", "agency_id");`);
  }

  async down() {
    this.addSql(`alter table "roles_entity" drop constraint "roles_entity_agency_id_foreign";`);

    this.addSql(`drop index "roles_entity_agency_id_index";`);
    this.addSql(`alter table "roles_entity" drop constraint "roles_entity_user_id_agency_id_unique";`);
    this.addSql(`alter table "roles_entity" drop column "agency_id";`);
  }

}
exports.Migration20260814163421 = Migration20260814163421;
