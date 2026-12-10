'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20261210074201 extends Migration {

  async up() {
    this.addSql(`create index "tour_entity_origin_city_id_index" on "tour_entity" ("origin_city_id");`);
  }

  async down() {
    this.addSql(`drop index "tour_entity_origin_city_id_index";`);
  }

}
exports.Migration20261210074201 = Migration20261210074201;
