'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20260827123722 extends Migration {

  async up() {
    this.addSql(`alter table "notification_entity" alter column "error_message" type text using ("error_message"::text);`);
    this.addSql(`alter table "notification_entity" alter column "error_message" set not null;`);
  }

  async down() {
    this.addSql(`alter table "notification_entity" alter column "error_message" type varchar(255) using ("error_message"::varchar(255));`);
    this.addSql(`alter table "notification_entity" alter column "error_message" drop not null;`);
  }

}
exports.Migration20260827123722 = Migration20260827123722;
