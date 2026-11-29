'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20261129191447 extends Migration {

  async up() {
    this.addSql(`create table "partner_attribution_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "key" uuid not null, "partner_id" int not null, "offer_id" int null, "tour_id" int null, "claimed_at" timestamptz not null, "expires_at" timestamptz not null, "previous_id" int null);`);
    this.addSql(`alter table "partner_attribution_entity" add constraint "partner_attribution_entity_key_unique" unique ("key");`);
    this.addSql(`create index "partner_attribution_entity_partner_id_index" on "partner_attribution_entity" ("partner_id");`);

    this.addSql(`alter table "partner_attribution_entity" add constraint "partner_attribution_entity_partner_id_foreign" foreign key ("partner_id") references "partner_entity" ("id") on update cascade;`);
    this.addSql(`alter table "partner_attribution_entity" add constraint "partner_attribution_entity_offer_id_foreign" foreign key ("offer_id") references "partner_offer_entity" ("id") on update cascade on delete set null;`);
    this.addSql(`alter table "partner_attribution_entity" add constraint "partner_attribution_entity_tour_id_foreign" foreign key ("tour_id") references "tour_entity" ("id") on update cascade on delete set null;`);
    this.addSql(`alter table "partner_attribution_entity" add constraint "partner_attribution_entity_previous_id_foreign" foreign key ("previous_id") references "partner_attribution_entity" ("id") on update cascade on delete set null;`);
  }

  async down() {
    this.addSql(`alter table "partner_attribution_entity" drop constraint "partner_attribution_entity_previous_id_foreign";`);

    this.addSql(`drop table if exists "partner_attribution_entity" cascade;`);
  }

}
exports.Migration20261129191447 = Migration20261129191447;
