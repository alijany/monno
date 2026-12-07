'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20261207201710 extends Migration {

  async up() {
    this.addSql(`alter table "tour_departure_entity" add column "seat_capacity" int null;`);

    this.addSql(`alter table "tour_order_entity" add column "departure_id" int null, add column "departure_date" timestamptz null, add column "return_date" timestamptz null;`);
    this.addSql(`alter table "tour_order_entity" add constraint "tour_order_entity_departure_id_foreign" foreign key ("departure_id") references "tour_departure_entity" ("id") on update cascade on delete set null;`);
    this.addSql(`create index "tour_order_entity_departure_id_index" on "tour_order_entity" ("departure_id");`);

    // Orders showed their tour's date until now; keep that as their snapshot.
    this.addSql(`update "tour_order_entity" o set "departure_date" = t."departure_date", "return_date" = t."return_date" from "tour_entity" t where t."id" = o."tour_id";`);
  }

  async down() {
    this.addSql(`alter table "tour_order_entity" drop constraint "tour_order_entity_departure_id_foreign";`);

    this.addSql(`alter table "tour_departure_entity" drop column "seat_capacity";`);

    this.addSql(`drop index "tour_order_entity_departure_id_index";`);
    this.addSql(`alter table "tour_order_entity" drop column "departure_id", drop column "departure_date", drop column "return_date";`);
  }

}
exports.Migration20261207201710 = Migration20261207201710;
