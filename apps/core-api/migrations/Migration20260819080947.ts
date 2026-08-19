'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20260819080947 extends Migration {

  async up() {
    this.addSql(`alter table "agency_inquiry_entity" drop constraint if exists "agency_inquiry_entity_kind_check";`);

    this.addSql(`alter table "agency_inquiry_entity" add constraint "agency_inquiry_entity_kind_check" check("kind" in ('demo', 'contact', 'support'));`);
  }

  async down() {
    this.addSql(`alter table "agency_inquiry_entity" drop constraint if exists "agency_inquiry_entity_kind_check";`);

    this.addSql(`alter table "agency_inquiry_entity" add constraint "agency_inquiry_entity_kind_check" check("kind" in ('demo', 'contact'));`);
  }

}
exports.Migration20260819080947 = Migration20260819080947;
