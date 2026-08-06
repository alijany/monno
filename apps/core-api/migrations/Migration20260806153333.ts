'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20260806153333 extends Migration {

  async up() {
    this.addSql(`alter table "agency_channel_entity" add column "review" jsonb null;`);
  }

  async down() {
    this.addSql(`alter table "agency_channel_entity" drop column "review";`);
  }

}
exports.Migration20260806153333 = Migration20260806153333;
