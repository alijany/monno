'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20261127153757 extends Migration {

  async up() {
    this.addSql(`create table "partner_selection_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "partner_id" int not null, "offer_id" int not null, "position" int not null, "selected_at" timestamptz not null);`);
    this.addSql(`create index "partner_selection_entity_partner_id_index" on "partner_selection_entity" ("partner_id");`);
    this.addSql(`alter table "partner_selection_entity" add constraint "partner_selection_entity_partner_id_offer_id_unique" unique ("partner_id", "offer_id");`);

    this.addSql(`alter table "partner_selection_entity" add constraint "partner_selection_entity_partner_id_foreign" foreign key ("partner_id") references "partner_entity" ("id") on update cascade on delete cascade;`);
    this.addSql(`alter table "partner_selection_entity" add constraint "partner_selection_entity_offer_id_foreign" foreign key ("offer_id") references "partner_offer_entity" ("id") on update cascade on delete cascade;`);
  }

  async down() {
    this.addSql(`drop table if exists "partner_selection_entity" cascade;`);
  }

}
exports.Migration20261127153757 = Migration20261127153757;
