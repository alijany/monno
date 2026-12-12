'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

/**
 * Capacity moves onto the departure date (docs/engine/tour-variants-and-pricing.md
 * §11). Hand-written over the generated column changes: every tour without a
 * departure row gets one, and no sold-out mark, seat count or held seat is lost.
 */
class Migration20261212184425 extends Migration {

  async up() {
    this.addSql(`alter table "tour_departure_entity" alter column "departure_date" drop not null;`);
    this.addSql(`alter table "tour_departure_entity" add column "sold_out" boolean not null default false, add column "sold_out_confirmed_at" timestamptz null;`);
    this.addSql(`alter table "tour_variant_entity" add column "sold_out" boolean not null default false;`);
    this.addSql(`alter table "tour_variant_entity" rename column "capacity_confirmed_at" to "sold_out_confirmed_at";`);

    // One row for every tour that has none, carrying its own date, or no date,
    // and its seat count. Orders placed on such a tour follow it to that row, so
    // the seats they hold still count.
    this.addSql(`with added as (
        insert into "tour_departure_entity"
          ("created_at", "updated_at", "tour_id", "departure_date", "return_date", "departure_date_raw", "return_date_raw", "seat_capacity")
        select now(), now(), t."id", t."departure_date", t."return_date", t."departure_date_raw", t."return_date_raw", t."seat_capacity"
          from "tour_entity" t
         where not exists (select 1 from "tour_departure_entity" d where d."tour_id" = t."id")
        returning "id", "tour_id"
      )
      update "tour_order_entity" o set "departure_id" = added."id"
        from added
       where o."tour_id" = added."tour_id" and o."departure_id" is null;`);

    // A tour marked full marks all its dates. A person's confirmation of the
    // tour covers each date too, except one only the source calls full.
    this.addSql(`update "tour_departure_entity" d
        set "sold_out" = t."capacity_status" = 'filled' or d."capacity_status" = 'filled',
            "sold_out_confirmed_at" = case
              when t."capacity_status" = 'filled' or d."capacity_status" <> 'filled'
              then t."capacity_confirmed_at" end
       from "tour_entity" t
      where t."id" = d."tour_id";`);
    this.addSql(`update "tour_variant_entity" set "sold_out" = "capacity_status" = 'filled';`);

    this.addSql(`alter table "tour_entity" drop column "capacity_status", drop column "capacity_confirmed_at", drop column "seat_capacity";`);
    this.addSql(`alter table "tour_variant_entity" drop column "capacity_status";`);
    this.addSql(`alter table "tour_departure_entity" drop column "capacity_status";`);
  }

  async down() {
    this.addSql(`alter table "tour_entity" add column "capacity_status" text check ("capacity_status" in ('available', 'filled', 'unknown')) not null default 'unknown', add column "capacity_confirmed_at" timestamptz null, add column "seat_capacity" int null;`);
    this.addSql(`alter table "tour_variant_entity" add column "capacity_status" text check ("capacity_status" in ('available', 'filled', 'unknown')) not null default 'unknown';`);
    this.addSql(`alter table "tour_departure_entity" add column "capacity_status" text check ("capacity_status" in ('available', 'filled', 'unknown')) not null default 'unknown';`);

    this.addSql(`update "tour_departure_entity" set "capacity_status" = 'filled' where "sold_out";`);
    this.addSql(`update "tour_variant_entity" set "capacity_status" = 'filled' where "sold_out";`);
    this.addSql(`update "tour_entity" t
        set "capacity_status" = case when d."full" then 'filled' else 'unknown' end,
            "capacity_confirmed_at" = d."confirmed_at"
       from (select "tour_id", bool_and("sold_out") as "full", max("sold_out_confirmed_at") as "confirmed_at"
               from "tour_departure_entity" where "source_status" = 'active' group by "tour_id") d
      where d."tour_id" = t."id";`);
    this.addSql(`update "tour_entity" t set "seat_capacity" = d."seat_capacity"
       from "tour_departure_entity" d
      where d."tour_id" = t."id" and d."departure_date" is null;`);
    this.addSql(`delete from "tour_departure_entity" where "departure_date" is null;`);

    this.addSql(`alter table "tour_departure_entity" alter column "departure_date" set not null;`);
    this.addSql(`alter table "tour_departure_entity" drop column "sold_out", drop column "sold_out_confirmed_at";`);
    this.addSql(`alter table "tour_variant_entity" drop column "sold_out";`);
    this.addSql(`alter table "tour_variant_entity" rename column "sold_out_confirmed_at" to "capacity_confirmed_at";`);
  }

}
exports.Migration20261212184425 = Migration20261212184425;
