'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20261204145546 extends Migration {

  async up() {
    this.addSql(`alter table "namad_import_runs" add column "download_id" int null;`);
    this.addSql(`create index "namad_import_runs_download_id_index" on "namad_import_runs" ("download_id");`);
  }

  async down() {
    this.addSql(`drop index "namad_import_runs_download_id_index";`);
    this.addSql(`alter table "namad_import_runs" drop column "download_id";`);
  }

}
exports.Migration20261204145546 = Migration20261204145546;
