'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20261204065622 extends Migration {

  async up() {
    this.addSql(`alter table "location_countries" add column "search_priority" int not null default 0;`);
    this.addSql(`alter table "location_countries" add constraint location_countries_search_priority_check check(search_priority >= -2 AND search_priority <= 2);`);

    this.addSql(`alter table "location_cities" add column "search_priority" int not null default 0;`);
    this.addSql(`alter table "location_cities" add constraint location_cities_search_priority_check check(search_priority >= -2 AND search_priority <= 2);`);
  }

  async down() {
    this.addSql(`alter table "location_cities" drop constraint location_cities_search_priority_check;`);
    this.addSql(`alter table "location_cities" drop column "search_priority";`);

    this.addSql(`alter table "location_countries" drop constraint location_countries_search_priority_check;`);
    this.addSql(`alter table "location_countries" drop column "search_priority";`);
  }

}
exports.Migration20261204065622 = Migration20261204065622;
