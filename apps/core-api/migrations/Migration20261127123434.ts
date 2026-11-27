'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20261127123434 extends Migration {

  async up() {
    this.addSql(`create table "partner_offer_entity" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "tour_id" int not null, "agency_id" int not null, "status" text check ("status" in ('open', 'closed')) not null, "commission_basis_points" int not null, "rate_changed_at" timestamptz not null, "cancellation_policy" text check ("cancellation_policy" in ('standard_package_v1')) not null, "policy_accepted_at" timestamptz not null, "policy_accepted_by_id" int not null, "opened_at" timestamptz not null, "opened_by_id" int not null, "closed_at" timestamptz null, "closed_by_id" int null);`);
    this.addSql(`alter table "partner_offer_entity" add constraint "partner_offer_entity_tour_id_unique" unique ("tour_id");`);
    this.addSql(`create index "partner_offer_entity_agency_id_index" on "partner_offer_entity" ("agency_id");`);
    this.addSql(`create index "partner_offer_entity_status_index" on "partner_offer_entity" ("status");`);

    this.addSql(`alter table "partner_offer_entity" add constraint "partner_offer_entity_tour_id_foreign" foreign key ("tour_id") references "tour_entity" ("id") on update cascade on delete cascade;`);
    this.addSql(`alter table "partner_offer_entity" add constraint "partner_offer_entity_agency_id_foreign" foreign key ("agency_id") references "agency_entity" ("id") on update cascade;`);
    this.addSql(`alter table "partner_offer_entity" add constraint "partner_offer_entity_policy_accepted_by_id_foreign" foreign key ("policy_accepted_by_id") references "user_entity" ("id") on update cascade;`);
    this.addSql(`alter table "partner_offer_entity" add constraint "partner_offer_entity_opened_by_id_foreign" foreign key ("opened_by_id") references "user_entity" ("id") on update cascade;`);
    this.addSql(`alter table "partner_offer_entity" add constraint "partner_offer_entity_closed_by_id_foreign" foreign key ("closed_by_id") references "user_entity" ("id") on update cascade on delete set null;`);
  }

  async down() {
    this.addSql(`drop table if exists "partner_offer_entity" cascade;`);
  }

}
exports.Migration20261127123434 = Migration20261127123434;
