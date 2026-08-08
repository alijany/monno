'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20260808010617 extends Migration {

  async up() {
    this.addSql(`create table "location_aliases" ("id" serial primary key, "created_at" timestamptz not null, "updated_at" timestamptz not null, "normalized_name" varchar(255) not null, "name" varchar(255) not null, "language" varchar(8) not null, "city_id" int null, "country_id" int null, "is_preferred" boolean not null default false);`);
    this.addSql(`create index "location_aliases_normalized_name_index" on "location_aliases" ("normalized_name");`);

    this.addSql(`alter table "location_aliases" add constraint "location_aliases_city_id_foreign" foreign key ("city_id") references "location_cities" ("id") on update cascade on delete set null;`);
    this.addSql(`alter table "location_aliases" add constraint "location_aliases_country_id_foreign" foreign key ("country_id") references "location_countries" ("id") on update cascade on delete set null;`);
  }

  async down() {
    this.addSql(`drop table if exists "location_aliases" cascade;`);
  }

}
exports.Migration20260808010617 = Migration20260808010617;
