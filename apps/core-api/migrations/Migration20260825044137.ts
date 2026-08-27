'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20260825044137 extends Migration {

  async up() {
    this.addSql(`alter table "agency_channel_entity" add column "content_language" text check ("content_language" in ('fa', 'en')) not null default 'fa';`);
    this.addSql(`alter table "tour_entity" add column "content_language" text check ("content_language" in ('fa', 'en')) not null default 'fa';`);
  }

  async down() {
    this.addSql(`alter table "tour_entity" drop column "content_language";`);
    this.addSql(`alter table "agency_channel_entity" drop column "content_language";`);
  }

}
exports.Migration20260825044137 = Migration20260825044137;
