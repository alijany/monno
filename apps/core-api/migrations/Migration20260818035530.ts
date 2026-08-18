'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const { Migration } = require('@mikro-orm/migrations');

class Migration20260818035530 extends Migration {

  async up() {
    this.addSql(`alter table "crawl_session_entity" drop constraint "crawl_session_entity_target_id_foreign";`);

    this.addSql(`alter table "crawl_job_entity" drop constraint "crawl_job_entity_target_id_foreign";`);

    this.addSql(`alter table "crawl_session_entity" add constraint "crawl_session_entity_target_id_foreign" foreign key ("target_id") references "crawl_target_entity" ("id") on update cascade on delete cascade;`);

    this.addSql(`alter table "crawl_job_entity" add constraint "crawl_job_entity_target_id_foreign" foreign key ("target_id") references "crawl_target_entity" ("id") on update cascade on delete cascade;`);
  }

  async down() {
    this.addSql(`alter table "crawl_job_entity" drop constraint "crawl_job_entity_target_id_foreign";`);

    this.addSql(`alter table "crawl_session_entity" drop constraint "crawl_session_entity_target_id_foreign";`);

    this.addSql(`alter table "crawl_job_entity" add constraint "crawl_job_entity_target_id_foreign" foreign key ("target_id") references "crawl_target_entity" ("id") on update cascade on delete no action;`);

    this.addSql(`alter table "crawl_session_entity" add constraint "crawl_session_entity_target_id_foreign" foreign key ("target_id") references "crawl_target_entity" ("id") on update cascade on delete no action;`);
  }

}
exports.Migration20260818035530 = Migration20260818035530;
