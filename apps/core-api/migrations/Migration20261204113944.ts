'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20261204113944 extends Migration {

  async up() {
    this.addSql(`alter table "hotels" drop constraint if exists "hotels_origin_check";`);

    this.addSql(`alter table "hotels" add column "namad_code" varchar(255) null, add column "namad_row_id" varchar(255) null, add column "namad_official" jsonb null, add column "pin_evidence" jsonb null;`);
    this.addSql(`alter table "hotels" add constraint "hotels_origin_check" check("origin" in ('manual', 'agency', 'namad'));`);
    this.addSql(`alter table "hotels" add constraint "hotels_namad_code_unique" unique ("namad_code");`);
    this.addSql(`alter table "hotels" add constraint "hotels_namad_row_id_unique" unique ("namad_row_id");`);
  }

  async down() {
    this.addSql(`alter table "hotels" drop constraint if exists "hotels_origin_check";`);

    this.addSql(`alter table "hotels" drop constraint "hotels_namad_code_unique";`);
    this.addSql(`alter table "hotels" drop constraint "hotels_namad_row_id_unique";`);
    this.addSql(`alter table "hotels" drop column "namad_code", drop column "namad_row_id", drop column "namad_official", drop column "pin_evidence";`);

    this.addSql(`update "hotels" set "origin" = 'manual' where "origin" = 'namad';`);
    this.addSql(`alter table "hotels" add constraint "hotels_origin_check" check("origin" in ('manual', 'agency'));`);
  }

}
exports.Migration20261204113944 = Migration20261204113944;
