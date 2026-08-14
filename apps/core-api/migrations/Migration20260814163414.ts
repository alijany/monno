'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20260814163414 extends Migration {

  async up() {
    this.addSql(`alter table "roles_entity" drop constraint if exists "roles_entity_role_check";`);

    this.addSql(`alter table "roles_entity" add constraint "roles_entity_role_check" check("role" in ('admin', 'user', 'agency_owner', 'agency_member'));`);
  }

  async down() {
    this.addSql(`alter table "roles_entity" drop constraint if exists "roles_entity_role_check";`);

    this.addSql(`alter table "roles_entity" add constraint "roles_entity_role_check" check("role" in ('admin', 'owner', 'manager', 'member', 'user', 'guest'));`);
  }

}
exports.Migration20260814163414 = Migration20260814163414;
