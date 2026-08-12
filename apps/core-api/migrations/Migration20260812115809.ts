'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20260812115809 extends Migration {

  async up() {
    this.addSql(`alter table "tour_entity" add column "image_sources" jsonb null;`);
  }

  async down() {
    this.addSql(`alter table "tour_entity" drop column "image_sources";`);
  }

}
exports.Migration20260812115809 = Migration20260812115809;
